use super::{SafeQClient, UserDetailType, LIST_ALL_USERS_PATH, UPDATE_USER_PATH};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};
use tauri::AppHandle;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct User {
    provider_id: i64,
    user_name: String,
    cards: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Page {
    items: Vec<User>,
    next_page_token: Option<String>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CardMove {
    source: String,
    target: String,
    cards: Vec<String>,
    conflict: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PreviewTarget {
    name: String,
    has_cards: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CardPreview {
    rows: Vec<CardMove>,
    issues: Vec<String>,
    targets: Vec<PreviewTarget>,
}

const HEADERS: [&str; 4] = [
    "SourceProviderID",
    "SourceUsername",
    "TargetUsername",
    "CardID",
];

fn query(params: &[(&str, &str)]) -> String {
    url::form_urlencoded::Serializer::new(String::new())
        .extend_pairs(params.iter().copied())
        .finish()
}

impl SafeQClient {
    async fn card_users(&self, provider: i64) -> Result<BTreeMap<String, Vec<String>>, String> {
        let mut users = BTreeMap::new();
        let mut seen = HashSet::new();
        let base = format!("{LIST_ALL_USERS_PATH}?providerid={provider}&maxrecords=1000");
        let mut path = base.clone();
        loop {
            let data = self.get_json(&path).await.map_err(|e| e.to_string())?;
            let page: Page =
                serde_json::from_value(data).map_err(|e| format!("Invalid user list: {e}"))?;
            for user in page.items {
                if user.provider_id != provider
                    || user.user_name.trim().is_empty()
                    || users.insert(user.user_name, user.cards).is_some()
                {
                    return Err(
                        "Unexpected provider, blank or duplicate username in user list".into(),
                    );
                }
            }
            let Some(token) = page.next_page_token.filter(|t| !t.is_empty()) else {
                break;
            };
            if !seen.insert(token.clone()) {
                return Err("Repeated page token; user list is incomplete".into());
            }
            path = format!("{base}&{}", query(&[("pagetoken", &token)]));
        }
        Ok(users)
    }

    async fn cards(&self, provider: i64, name: &str) -> Result<Vec<String>, String> {
        let params = query(&[("username", name), ("providerid", &provider.to_string())]);
        let data = self
            .get_json(&format!("{UPDATE_USER_PATH}?{params}"))
            .await
            .map_err(|e| e.to_string())?;
        let user: User =
            serde_json::from_value(data).map_err(|e| format!("Invalid user response: {e}"))?;
        if user.provider_id != provider || user.user_name != name {
            return Err("SAFEQ returned a different user or provider".into());
        }
        Ok(user.cards)
    }

    async fn write_cards(&self, provider: i64, name: &str, cards: &[String]) -> Result<(), String> {
        let encoded: String = url::form_urlencoded::byte_serialize(name.as_bytes()).collect();
        let path = format!("{UPDATE_USER_PATH}/{}", encoded.replace('+', "%20"));
        let result = self
            .post_form(&path, &card_form(provider, cards))
            .await
            .map_err(|e| e.to_string())?;
        match result["errorCode"].as_i64() {
            Some(0) => Ok(()),
            Some(code) => Err(format!("SAFEQ returned error code {code}")),
            None => Err("Missing SAFEQ error code".into()),
        }
    }
}

fn card_form(provider: i64, cards: &[String]) -> Vec<(&'static str, String)> {
    let mut form = vec![("providerid", provider.to_string())];
    let kind = UserDetailType::CardId as i32;
    if cards.is_empty() {
        form.push(("detailtype", kind.to_string()));
    }
    for card in cards {
        form.push(("detailtype", kind.to_string()));
        form.push(("detaildata", card.clone()));
    }
    form
}

type Users = BTreeMap<String, Vec<String>>;

fn export(provider: i64, users: &Users) -> Result<String, String> {
    let mut csv = csv::Writer::from_writer(Vec::new());
    csv.write_record(HEADERS).map_err(|e| e.to_string())?;
    let id = provider.to_string();
    for (name, cards) in users {
        for card in cards {
            csv.write_record([&id, name, name, card])
                .map_err(|e| e.to_string())?;
        }
    }
    if users.values().all(Vec::is_empty) {
        return Err("No cards found for this provider".into());
    }
    String::from_utf8(csv.into_inner().map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn export_cards(app: AppHandle, source_id: i64) -> Result<String, String> {
    let client = SafeQClient::from_store(&app).map_err(|e| e.to_string())?;
    export(source_id, &client.card_users(source_id).await?)
}

fn same_cards(a: &[String], b: &[String]) -> bool {
    let expected: HashSet<_> = a.iter().collect();
    expected.len() == a.len() && a.len() == b.len() && expected == b.iter().collect()
}

fn preview(
    content: &str,
    source_id: i64,
    sources: &Users,
    targets: &Users,
) -> Result<CardPreview, String> {
    let content = content.strip_prefix('\u{feff}').unwrap_or(content);
    let delimiter = if content.lines().next().unwrap_or_default().contains(';') {
        b';'
    } else {
        b','
    };
    let mut reader = csv::ReaderBuilder::new()
        .delimiter(delimiter)
        .flexible(true)
        .from_reader(content.as_bytes());
    if !reader
        .headers()
        .map_err(|e| e.to_string())?
        .iter()
        .eq(HEADERS)
    {
        return Err(format!("Expected columns: {}", HEADERS.join(", ")));
    }
    let mut groups = BTreeMap::new();
    let mut seen: HashMap<String, String> = HashMap::new();
    let mut invalid_sources = HashSet::new();
    let mut issues = Vec::new();
    for (i, row) in reader.records().enumerate() {
        let row = match row {
            Ok(row) => row,
            Err(error) => {
                issues.push(format!("Record {}: {error}", i + 2));
                continue;
            }
        };
        let source = row.get(1).unwrap_or("");
        let problem = if row.len() != HEADERS.len() {
            Some("expected four columns")
        } else if row[0].parse::<i64>() != Ok(source_id) {
            Some("wrong or missing source provider")
        } else if source.trim().is_empty() {
            Some("missing source username")
        } else if row[3].trim().is_empty() {
            Some("missing card ID")
        } else {
            None
        };
        if let Some(problem) = problem {
            issues.push(format!("Record {}: {problem}", i + 2));
            if !source.trim().is_empty() {
                invalid_sources.insert(source.to_string());
            }
            continue;
        }
        let entry = groups
            .entry(source.to_string())
            .or_insert_with(|| CardMove {
                source: source.into(),
                target: row[2].into(),
                cards: Vec::new(),
                conflict: None,
            });
        if entry.target != row[2] {
            issues.push(format!("Record {}: inconsistent target for source user", i + 2));
            invalid_sources.insert(source.to_string());
        }
        if let Some(previous_source) = seen.get(&row[3]) {
            issues.push(format!("Record {}: duplicate card ID", i + 2));
            invalid_sources.insert(previous_source.clone());
            invalid_sources.insert(source.to_string());
            continue;
        }
        seen.insert(row[3].to_string(), source.to_string());
        entry.cards.push(row[3].into());
    }
    for item in groups.values_mut() {
        let reason = match sources.get(&item.source) {
            _ if invalid_sources.contains(&item.source) => "Invalid CSV record for source user",
            None => "Source user not found",
            Some(cards) if !same_cards(cards, &item.cards) => "Source cards differ from CSV",
            _ => continue,
        };
        item.conflict = Some(reason.into());
    }
    if groups.is_empty() && issues.is_empty() {
        issues.push("No card records found".into());
    }
    Ok(CardPreview {
        rows: groups.into_values().collect(),
        issues,
        targets: targets
            .iter()
            .map(|(name, cards)| PreviewTarget {
                name: name.clone(),
                has_cards: !cards.is_empty(),
            })
            .collect(),
    })
}

#[tauri::command]
pub async fn preview_cards(
    app: AppHandle,
    source_id: i64,
    target_id: i64,
    content: String,
) -> Result<CardPreview, String> {
    if source_id == target_id {
        return Err("Select different providers".into());
    }
    let client = SafeQClient::from_store(&app).map_err(|e| e.to_string())?;
    preview(
        &content,
        source_id,
        &client.card_users(source_id).await?,
        &client.card_users(target_id).await?,
    )
}

#[tauri::command]
pub async fn move_cards(
    app: AppHandle,
    source_id: i64,
    target_id: i64,
    item: CardMove,
) -> Result<(), String> {
    let client = SafeQClient::from_store(&app).map_err(|e| e.to_string())?;
    transfer_cards(&client, source_id, target_id, item).await
}

async fn transfer_cards(
    client: &SafeQClient,
    source_id: i64,
    target_id: i64,
    item: CardMove,
) -> Result<(), String> {
    if source_id == target_id
        || item.conflict.is_some()
        || item.cards.is_empty()
        || item.cards.iter().any(|c| c.trim().is_empty())
        || [&item.source, &item.target]
            .iter()
            .any(|s| matches!(s.trim(), "" | "." | ".."))
    {
        return Err("Invalid card migration".into());
    }
    let source = || client.cards(source_id, &item.source);
    let target = || client.cards(target_id, &item.target);
    if !same_cards(&item.cards, &source().await?) || !target().await?.is_empty() {
        return Err("Assignments changed since preview; no cards moved".into());
    }
    apply_transfer(client, source_id, target_id, &item).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::TcpListener;

    #[test]
    fn csv_preserves_card_strings_and_checks_complete_mappings() {
        let sources = Users::from([
            ("a,b".into(), vec!["001".into(), "002".into()]),
            ("other".into(), vec!["003".into()]),
        ]);
        let targets = Users::from([("new".into(), vec![]), ("other".into(), vec!["004".into()])]);
        let csv = export(1, &sources)
            .unwrap()
            .replace("\"a,b\",\"a,b\"", "\"a,b\",new");
        let rows = preview(&csv, 1, &sources, &targets).unwrap().rows;
        assert_eq!(rows[0].target, "new");
        assert_eq!(rows[0].cards, ["001", "002"]);
        assert!(rows[0].conflict.is_none());
        assert!(rows[1].conflict.is_none());
        assert_eq!(preview(&csv, 2, &sources, &targets).unwrap().issues.len(), 3);
        let duplicate = preview(&csv.replace("002", "001"), 1, &sources, &targets).unwrap();
        assert_eq!(duplicate.issues.len(), 1);
        assert!(duplicate.rows[0].conflict.is_some());
        let changed = preview(&csv.replace("002", "009"), 1, &sources, &targets).unwrap();
        assert!(changed.rows[0].conflict.is_some());
    }

    #[test]
    fn preview_accepts_export_bom() {
        let sources = Users::from([("alice".into(), vec!["001".into()])]);
        let targets = Users::from([("alice".into(), vec![])]);
        let csv = format!("\u{feff}{}", export(1, &sources).unwrap());
        let rows = preview(&csv, 1, &sources, &targets).unwrap().rows;
        assert_eq!(rows.len(), 1);
        assert!(rows[0].conflict.is_none());
    }

    #[test]
    fn preview_reports_invalid_records_and_keeps_other_users() {
        let sources = Users::from([
            ("alice".into(), vec!["001".into(), "002".into()]),
            ("bob".into(), vec!["003".into()]),
            ("carol".into(), vec!["005".into()]),
        ]);
        let targets = Users::from([("bob".into(), vec![])]);
        let csv = "SourceProviderID,SourceUsername,TargetUsername,CardID\n\
                   1,alice,alice,001\n\
                   1,alice,alice,\n\
                   1,bob,,003\n\
                   1,,nobody,004\n\
                   1,bob,bob\n\
                   1,carol,,005\n";
        let result = preview(csv, 1, &sources, &targets).unwrap();
        assert_eq!(result.issues.len(), 3);
        assert_eq!(result.rows.len(), 3);
        assert!(result.rows.iter().filter(|row| row.source != "carol").all(|row| row.conflict.is_some()));
        assert!(result.rows.iter().any(|row| row.source == "bob" && row.target.is_empty()));
        assert!(result.rows.iter().any(|row| row.source == "carol" && row.target.is_empty() && row.conflict.is_none()));
    }

    #[test]
    fn preview_blocks_duplicate_card_owners_but_keeps_unrelated_users() {
        let sources = Users::from([
            ("alice".into(), vec!["001".into()]),
            ("bob".into(), vec!["001".into()]),
            ("carol".into(), vec!["003".into()]),
        ]);
        let csv = "SourceProviderID,SourceUsername,TargetUsername,CardID\n\
                   1,alice,alice,001\n1,bob,bob,001\n1,carol,carol,003\n";
        let result = preview(csv, 1, &sources, &Users::new()).unwrap();
        assert_eq!(result.issues.len(), 1);
        assert!(result.rows[0].conflict.is_some());
        assert!(result.rows[1].conflict.is_some());
        assert!(result.rows[2].conflict.is_none());
    }

    fn simulate(partial: bool) -> Result<(), String> {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let client = SafeQClient {
            base_url: format!("http://{}", server.local_addr().unwrap()),
            api_key: "test".into(),
            http: reqwest::Client::builder().no_proxy().build().unwrap(),
        };
        let worker = std::thread::spawn(move || {
            let mut cards = [vec!["001", "002"], vec![]];
            let mut writes = Vec::new();
            for stream in server.incoming() {
                let mut reader = BufReader::new(stream.unwrap());
                let mut request = String::new();
                reader.read_line(&mut request).unwrap();
                if request.starts_with("STOP") {
                    break;
                }
                let mut length = 0;
                for line in reader.by_ref().lines() {
                    let header = line.unwrap().to_lowercase();
                    if header.is_empty() {
                        break;
                    }
                    if let Some(size) = header.strip_prefix("content-length: ") {
                        length = size.parse().unwrap();
                    }
                }
                let mut body = vec![0; length];
                reader.read_exact(&mut body).unwrap();
                let body = String::from_utf8(body).unwrap();
                let response = if request.starts_with("POST ") {
                        match body.as_str() {
                            "providerid=1&detailtype=4" => cards[0].clear(),
                            "providerid=2&detailtype=4&detaildata=001&detailtype=4&detaildata=002" => {
                                cards[1] = if partial { vec!["001"] } else { vec!["001", "002"] };
                            }
                            "providerid=1&detailtype=4&detaildata=002" => cards[0] = vec!["002"],
                            _ => panic!("Unexpected update: {body}"),
                        }
                        writes.push(body);
                        serde_json::json!({"errorCode":0})
                    } else {
                        let index = usize::from(request.contains("providerid=2"));
                        serde_json::json!({"userName":"alice","providerId":index+1,"cards":cards[index]})
                    }.to_string();
                write!(
                    reader.get_mut(),
                    "HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{response}",
                    response.len()
                )
                .unwrap();
            }
            assert_eq!(writes.len(), if partial { 3 } else { 2 });
            assert_eq!(cards[0], if partial { vec!["002"] } else { vec![] });
        });
        let result = tauri::async_runtime::block_on(transfer_cards(
            &client,
            1,
            2,
            CardMove {
                source: "alice".into(),
                target: "alice".into(),
                cards: vec!["001".into(), "002".into()],
                conflict: None,
            },
        ));
        let mut stop =
            std::net::TcpStream::connect(client.base_url.trim_start_matches("http://")).unwrap();
        stop.write_all(b"STOP\n").unwrap();
        worker.join().unwrap();
        result
    }

    #[test]
    fn verifies_all_cards_after_transfer() {
        simulate(false).unwrap();
    }

    #[test]
    fn partial_update_restores_missing_card_and_reports_failure() {
        assert!(simulate(true).unwrap_err().contains("Check both users"));
    }
}
async fn apply_transfer(
    client: &SafeQClient,
    source_id: i64,
    target_id: i64,
    item: &CardMove,
) -> Result<(), String> {
    let source = || client.cards(source_id, &item.source);
    let target = || client.cards(target_id, &item.target);
    let transfer = async {
        client.write_cards(source_id, &item.source, &[]).await?;
        if !source().await?.is_empty() || !target().await?.is_empty() {
            return Err("Unexpected assignments after removal".to_string());
        }
        client
            .write_cards(target_id, &item.target, &item.cards)
            .await?;
        if !same_cards(&item.cards, &target().await?) || !source().await?.is_empty() {
            return Err("Card transfer did not verify".to_string());
        }
        Ok(())
    }
    .await;
    let Err(error) = transfer else { return Ok(()) };

    // Never clear the destination during recovery: it could contain concurrent changes.
    let recovery = async {
        let current = source().await?;
        let received = target().await?;
        if same_cards(&item.cards, &current) && received.is_empty() {
            return Ok("Original assignments intact");
        }
        if !current.is_empty() || received.iter().any(|c| !item.cards.contains(c)) {
            return Err("Unexpected assignments".to_string());
        }
        let missing: Vec<_> = item
            .cards
            .iter()
            .filter(|c| !received.contains(c))
            .cloned()
            .collect();
        if !missing.is_empty() {
            client
                .write_cards(source_id, &item.source, &missing)
                .await?;
        }
        if !same_cards(&missing, &source().await?) || !same_cards(&received, &target().await?) {
            return Err("Recovery did not verify".to_string());
        }
        Ok(if received.is_empty() {
            "Original cards restored"
        } else {
            "Check both users: some or all cards are on the target"
        })
    }
    .await;
    Err(match recovery {
        Ok(status) => format!("{error}. {status}"),
        Err(reason) => format!(
            "{error}. Manual recovery required: {reason}. Check both users against the CSV."
        ),
    })
}
