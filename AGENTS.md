# AGENTS.md

## Node.js and FNM

Use [Fast Node Manager (FNM)](https://github.com/Schniz/fnm) for Node.js version management on this repository.

- Before running npm, Vite, or Tauri commands, initialize FNM in the current PowerShell session:

  ```powershell
  fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression
  ```

- Prefer the highest Node.js version already installed by FNM that is supported by this project. Vite 7 requires Node.js 20.19+ or 22.12+.
- The highest installed FNM version in the current environment is `v26.15.1`; select it before running project commands:

  ```powershell
  fnm use 26.15.1
  ```
- List installed versions and inspect the active version:

  ```powershell
  fnm list
  fnm current
  ```

- Select the highest compatible installed major/minor version explicitly, for example:

  ```powershell
  fnm use 24
  fnm use 22
  fnm use 20
  ```

  Use the highest compatible version in the order above. Do not install a new Node.js version merely to run repository commands unless the highest installed FNM version does not satisfy the supported range.
- Do not use `nvm`, system Node.js, or a guessed version when FNM is available.

## Project layout

- Frontend: `src/`
- Rust backend: `src-tauri/`
- React entry: `src/main.tsx`
- App routing and layout: `src/App.tsx`
- SAFEQ API bridge: `src-tauri/src/lib.rs` and `src-tauri/src/safeq_api.rs`
- Settings storage: `src/services/settingsStore.ts`

## Development commands

Initialize FNM first, then run:

```powershell
npm install
npm run dev
npm run build
npm run tauri dev
npm run tauri build
```

Use `npm run build` for frontend and TypeScript validation. Use `npm run tauri dev` when desktop or Rust integration behavior must be checked.

## Frontend conventions

- Use React 19 with the existing `react-dom/client` entry API.
- Keep route and navigation changes in `src/App.tsx`.
- Preserve strict TypeScript configuration and existing component patterns.
- Keep Tauri bridge calls typed with `invoke<MyType>(...)`.
- Settings use `@tauri-apps/plugin-store` through `src/services/settingsStore.ts`; do not duplicate credential storage.

## Rust and Tauri conventions

- Implement backend logic in `src-tauri/src/lib.rs` or existing Rust modules such as `src-tauri/src/safeq_api.rs`, not in `main.rs`.
- Register new Tauri commands in `tauri::generate_handler!`.
- Update the matching React call site and required Tauri capability permissions for JS/Rust features.
- The SAFEQ API authenticates with `X-Api-Key` and the existing account/provider/user request flow.

## Change validation

- Make the smallest complete change and preserve existing behavior.
- Validate the directly affected frontend or Rust surface.
- Run `npm run build` after frontend changes.
- Run the relevant Rust checks or `npm run tauri dev` build when backend behavior changes.
