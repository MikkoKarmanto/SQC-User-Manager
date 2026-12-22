use std::fmt;

use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use tauri_plugin_store::StoreExt;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use url::Url;

use crate::url_utils::UrlUtils;

const SETTINGS_FILE: &str = "safeq-settings.json";
const SETTINGS_KEY: &str = "safeqCredentials";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SafeQSettings {
    pub tenant_url: String,
    pub api_key: String,
    #[serde(default)]
    pub pin_length: Option<usize>,
    #[serde(default)]
    pub otp_length: Option<usize>,
    #[serde(default)]
    pub otp_use_uppercase: Option<bool>,
    #[serde(default)]
    pub otp_use_lowercase: Option<bool>,
    #[serde(default)]
    pub otp_use_numbers: Option<bool>,
    #[serde(default)]
    pub otp_use_special: Option<bool>,
    #[serde(default)]
    pub otp_exclude_characters: Option<String>,
    #[serde(default)]
    pub short_id_length: Option<usize>,
    #[serde(default)]
    pub short_id_use_uppercase: Option<bool>,
    #[serde(default)]
    pub short_id_use_lowercase: Option<bool>,
    #[serde(default)]
    pub short_id_use_numbers: Option<bool>,
    #[serde(default)]
    pub short_id_use_special: Option<bool>,
    #[serde(default)]
    pub email_settings: EmailSettings,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum EmailDeliveryMethod {
    Desktop,
    Graph,
}

impl Default for EmailDeliveryMethod {
    fn default() -> Self {
        Self::Desktop
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmailTemplateSettings {
    #[serde(default)]
    pub subject: String,
    #[serde(default)]
    pub body: String,
}

impl EmailTemplateSettings {
    pub fn default_pin_template() -> Self {
        Self {
            subject: "Your SAFEQ PIN".to_string(),
            body: "Hello {{fullName || userName}},\n\nYour new SAFEQ PIN is {{pin}}.\nUse this code to access printers that require a numeric PIN.\n\nThanks,\nSAFEQ Cloud Administrator".to_string(),
        }
    }

    pub fn default_otp_template() -> Self {
        Self {
            subject: "Your SAFEQ OTP".to_string(),
            body: "Hello {{fullName || userName}},\n\nYour one-time password is {{otp}}.\nEnter this code when the portal or device asks for an OTP.\n\nThanks,\nSAFEQ Cloud Administrator".to_string(),
        }
    }
}

impl Default for EmailTemplateSettings {
    fn default() -> Self {
        Self {
            subject: String::new(),
            body: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmailSettings {
    #[serde(default)]
    pub method: EmailDeliveryMethod,
    #[serde(default)]
    pub graph_tenant_id: Option<String>,
    #[serde(default)]
    pub graph_client_id: Option<String>,
    #[serde(default)]
    pub graph_client_secret: Option<String>,
    #[serde(default)]
    pub graph_sender_address: Option<String>,
    #[serde(default = "EmailTemplateSettings::default_pin_template")]
    pub pin_template: EmailTemplateSettings,
    #[serde(default = "EmailTemplateSettings::default_otp_template")]
    pub otp_template: EmailTemplateSettings,
}

impl Default for EmailSettings {
    fn default() -> Self {
        Self {
            method: EmailDeliveryMethod::Desktop,
            graph_tenant_id: None,
            graph_client_id: None,
            graph_client_secret: None,
            graph_sender_address: None,
            pin_template: EmailTemplateSettings::default_pin_template(),
            otp_template: EmailTemplateSettings::default_otp_template(),
        }
    }
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredSafeQSettings {
    #[serde(default)]
    tenant_url: String,
    #[serde(default)]
    api_key: String,
    #[serde(default)]
    pin_length: Option<usize>,
    #[serde(default)]
    otp_length: Option<usize>,
    #[serde(default)]
    otp_use_uppercase: Option<bool>,
    #[serde(default)]
    otp_use_lowercase: Option<bool>,
    #[serde(default)]
    otp_use_numbers: Option<bool>,
    #[serde(default)]
    otp_use_special: Option<bool>,
    #[serde(default)]
    otp_exclude_characters: Option<String>,
    #[serde(default)]
    short_id_length: Option<usize>,
    #[serde(default)]
    short_id_use_uppercase: Option<bool>,
    #[serde(default)]
    short_id_use_lowercase: Option<bool>,
    #[serde(default)]
    short_id_use_numbers: Option<bool>,
    #[serde(default)]
    short_id_use_special: Option<bool>,
    #[serde(default)]
    email_settings: EmailSettings,
}

#[derive(Debug)]
pub enum SettingsLoadError {
    Store(tauri_plugin_store::Error),
    Deserialize(serde_json::Error),
    ProtectedCredential(String),
    MissingTenantUrl,
    MissingApiKey,
    InsecureTenantUrl,
}

impl fmt::Display for SettingsLoadError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Store(error) => write!(f, "failed to access SAFEQ settings store: {error}"),
            Self::Deserialize(error) => write!(f, "failed to parse SAFEQ settings: {error}"),
            Self::ProtectedCredential(error) => write!(f, "failed to read protected credential: {error}"),
            Self::MissingTenantUrl => write!(f, "tenant URL is not configured"),
            Self::MissingApiKey => write!(f, "API key is not configured"),
            Self::InsecureTenantUrl => write!(f, "tenant URL must use HTTPS"),
        }
    }
}

impl std::error::Error for SettingsLoadError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Store(error) => Some(error),
            Self::Deserialize(error) => Some(error),
            Self::ProtectedCredential(_)
            | Self::MissingTenantUrl
            | Self::MissingApiKey
            | Self::InsecureTenantUrl => None,
        }
    }
}

const PROTECTED_PREFIX: &str = "dpapi:";

#[cfg(windows)]
#[repr(C)]
struct DataBlob {
    cb_data: u32,
    pb_data: *mut u8,
}

#[cfg(windows)]
#[link(name = "Crypt32")]
extern "system" {
    fn CryptProtectData(
        data_in: *const DataBlob,
        description: *const u16,
        optional_entropy: *const DataBlob,
        reserved: *mut std::ffi::c_void,
        prompt_struct: *mut std::ffi::c_void,
        flags: u32,
        data_out: *mut DataBlob,
    ) -> i32;

    fn CryptUnprotectData(
        data_in: *const DataBlob,
        description: *mut *mut u16,
        optional_entropy: *const DataBlob,
        reserved: *mut std::ffi::c_void,
        prompt_struct: *mut std::ffi::c_void,
        flags: u32,
        data_out: *mut DataBlob,
    ) -> i32;
}

#[cfg(windows)]
#[link(name = "Kernel32")]
extern "system" {
    fn LocalFree(value: *mut std::ffi::c_void) -> *mut std::ffi::c_void;
}

#[cfg(windows)]
fn protect_secret(secret: &str) -> Result<String, String> {
    let bytes = secret.as_bytes();
    let input = DataBlob {
        cb_data: bytes.len().try_into().map_err(|_| "Secret is too large")?,
        pb_data: bytes.as_ptr() as *mut u8,
    };
    let mut output = DataBlob {
        cb_data: 0,
        pb_data: std::ptr::null_mut(),
    };

    let result = unsafe {
        CryptProtectData(
            &input,
            std::ptr::null(),
            std::ptr::null(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            0,
            &mut output,
        )
    };

    if result == 0 {
        return Err("Unable to protect the stored credential".to_string());
    }

    if output.pb_data.is_null() || output.cb_data == 0 {
        return Err("Protected credential was empty".to_string());
    }

    let encrypted =
        unsafe { std::slice::from_raw_parts(output.pb_data, output.cb_data as usize) }.to_vec();
    unsafe {
        LocalFree(output.pb_data.cast());
    }
    Ok(format!("{PROTECTED_PREFIX}{}", BASE64.encode(encrypted)))
}

#[cfg(windows)]
fn unprotect_secret(secret: &str) -> Result<String, String> {
    let Some(encoded) = secret.strip_prefix(PROTECTED_PREFIX) else {
        return Ok(secret.to_string());
    };
    let encrypted = BASE64
        .decode(encoded)
        .map_err(|_| "Stored protected credential is invalid".to_string())?;
    let input = DataBlob {
        cb_data: encrypted.len().try_into().map_err(|_| "Credential is too large")?,
        pb_data: encrypted.as_ptr() as *mut u8,
    };
    let mut output = DataBlob {
        cb_data: 0,
        pb_data: std::ptr::null_mut(),
    };

    let result = unsafe {
        CryptUnprotectData(
            &input,
            std::ptr::null_mut(),
            std::ptr::null(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            0,
            &mut output,
        )
    };

    if result == 0 {
        return Err("Unable to unprotect the stored credential".to_string());
    }

    if output.pb_data.is_null() || output.cb_data == 0 {
        return Err("Unprotected credential was empty".to_string());
    }

    let decrypted =
        unsafe { std::slice::from_raw_parts(output.pb_data, output.cb_data as usize) }.to_vec();
    unsafe {
        LocalFree(output.pb_data.cast());
    }
    String::from_utf8(decrypted).map_err(|_| "Stored credential is not valid text".to_string())
}

#[cfg(not(windows))]
fn protect_secret(_secret: &str) -> Result<String, String> {
    Err("Secure credential storage is only available on Windows".to_string())
}

#[cfg(not(windows))]
fn unprotect_secret(secret: &str) -> Result<String, String> {
    Ok(secret.to_string())
}

pub fn save_safeq_settings(app: &AppHandle, mut settings: SafeQSettings) -> Result<(), String> {
    settings.tenant_url = UrlUtils::normalize_tenant_url(&settings.tenant_url);
    settings.api_key = settings.api_key.trim().to_owned();
    if settings.tenant_url.is_empty() {
        return Err("tenant URL is not configured".to_string());
    }
    if settings.api_key.is_empty() {
        return Err("API key is not configured".to_string());
    }
    let tenant_url =
        Url::parse(&settings.tenant_url).map_err(|_| "tenant URL is invalid".to_string())?;
    if tenant_url.scheme() != "https" {
        return Err("tenant URL must use HTTPS".to_string());
    }

    settings.api_key = protect_secret(&settings.api_key)?;
    if let Some(secret) = settings.email_settings.graph_client_secret.as_deref() {
        if !secret.trim().is_empty() {
            settings.email_settings.graph_client_secret =
                Some(protect_secret(secret.trim())?);
        } else {
            settings.email_settings.graph_client_secret = None;
        }
    }

    let store = app.store(SETTINGS_FILE).map_err(|error| error.to_string())?;
    store.set(
        SETTINGS_KEY,
        serde_json::to_value(settings).map_err(|error| error.to_string())?,
    );
    store.save().map_err(|error| error.to_string())
}

pub fn load_safeq_settings(app: &AppHandle) -> Result<Option<SafeQSettings>, SettingsLoadError> {
    let store = app.store(SETTINGS_FILE).map_err(SettingsLoadError::Store)?;

    if let Some(raw_value) = store.get(SETTINGS_KEY) {
        let stored: StoredSafeQSettings =
            serde_json::from_str(&raw_value.to_string()).map_err(SettingsLoadError::Deserialize)?;

        let tenant_url = UrlUtils::normalize_tenant_url(&stored.tenant_url);
        let api_key = unprotect_secret(stored.api_key.trim())
            .map_err(SettingsLoadError::ProtectedCredential)?
            .trim()
            .to_owned();
        let mut email_settings = stored.email_settings;
        if let Some(secret) = email_settings.graph_client_secret.as_deref() {
            email_settings.graph_client_secret = Some(
                unprotect_secret(secret)
                    .map_err(SettingsLoadError::ProtectedCredential)?
                    .trim()
                    .to_owned(),
            );
        }

        if tenant_url.is_empty() && api_key.is_empty() {
            return Ok(None);
        }

        if tenant_url.is_empty() {
            return Err(SettingsLoadError::MissingTenantUrl);
        }
        if Url::parse(&tenant_url)
            .map(|url| url.scheme() != "https")
            .unwrap_or(true)
        {
            return Err(SettingsLoadError::InsecureTenantUrl);
        }

        if api_key.is_empty() {
            return Err(SettingsLoadError::MissingApiKey);
        }

        Ok(Some(SafeQSettings {
            tenant_url,
            api_key,
            pin_length: stored.pin_length,
            otp_length: stored.otp_length,
            otp_use_uppercase: stored.otp_use_uppercase,
            otp_use_lowercase: stored.otp_use_lowercase,
            otp_use_numbers: stored.otp_use_numbers,
            otp_use_special: stored.otp_use_special,
            otp_exclude_characters: stored.otp_exclude_characters,
            short_id_length: stored.short_id_length,
            short_id_use_uppercase: stored.short_id_use_uppercase,
            short_id_use_lowercase: stored.short_id_use_lowercase,
            short_id_use_numbers: stored.short_id_use_numbers,
            short_id_use_special: stored.short_id_use_special,
            email_settings,
        }))
    } else {
        Ok(None)
    }
}
