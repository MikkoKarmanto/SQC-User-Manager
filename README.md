# SafeQ Cloud User Manager

A desktop application for managing users in SafeQ Cloud environments. Built with Tauri, React, and TypeScript.

## Features

- **User Management**: View and edit users across different authentication providers
- **PIN/OTP Generation**: Generate secure PIN codes and OTP tokens for users
- **Bulk Import**: Import users from CSV files with automatic credential generation
- **Provider Support**: Manage users from multiple authentication providers (Local, Entra ID, etc.)
- **Settings Management**: Configure SafeQ Cloud tenant URL and API key

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite
- **Backend**: Tauri 2 (Rust), SafeQ Cloud API integration
- **UI Components**: Custom React components with CSS
- **State Management**: React hooks and Tauri store plugin
- **Build Tools**: Vite for frontend, Cargo for Rust

## Prerequisites

- Node.js (v18 or later)
- Rust (latest stable)
- SafeQ Cloud environment with API access

## Installation

1. Clone the repository:

   ```bash
   git clone <repository-url>
   cd sqc-user-manager
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Configure SafeQ Cloud settings:
   - Launch the application
   - Go to Settings tab
   - Enter your SafeQ Cloud tenant URL and API key

## Development

### Frontend Only (Browser Preview)

```bash
npm run dev
```

This starts the Vite dev server for browser-based development without Rust backend.

### Full Desktop App

```bash
npm run tauri dev
```

This compiles the Rust backend and launches the desktop application.

### Updating Native Icons

After changing `public/splash-logo.svg`, regenerate the native icons with:

```bash
npm run tauri -- icon public/splash-logo.svg
```

Keep `src-tauri/icons/app-icon.svg` in sync with the same artwork.

### Build for Production

```bash
npm run build
npm run tauri build
```

## Usage

### User Management

- **Users Tab**: View users grouped by authentication provider
- **Edit Users**: Click on a user to modify details, generate PIN/OTP
- **Settings Tab**: Configure API connection

### Card Migration (test before production)

1. Select **Card Migration**, choose the old provider and export the CSV. Keep a secure, unmodified backup: it contains access card IDs.
2. Open a copy as UTF-8 text (comma or semicolon separated). Import all columns as text to preserve leading zeros. Each card has a row: `SourceProviderID,SourceUsername,TargetUsername,CardID`. By default the usernames match. Edit `TargetUsername` for renamed accounts. To exclude a user, remove all their rows.
3. Select the new provider and the CSV, then preview. Invalid records are reported without hiding valid users; a user with invalid or incomplete card records is skipped. Source usernames must match the source provider exactly. Source-to-target matching is exact by default, even when the CSV specifies a different target; enable case-insensitive or domain-independent matching if needed. To override matching for an individual user, type an exact target username or use **Select** to choose one. Ambiguous matches must be resolved by selecting an exact username. Missing or blank targets, changed card sets, shared destinations and targets with existing cards are skipped. No users are created.
4. Test with disposable accounts first, including a multi-card user. Confirm only after reviewing the mappings. Do not close the app or change users during migration. The API key needs user read, modify and card management permissions.

Use the status filter to review migration results without changing which ready users are moved. **Export report** saves the visible users and all CSV record issues. The report contains card IDs and must be stored securely.

SAFEQ requires unique card assignments. The app first clears the old user's cards, then sends repeated card details in one update and verifies both accounts. This is **not atomic**. The [update API](https://docs.ysoft.cloud/api/latest/safeq-cloud/api-functions#Update-user-details) documents only the first detail being applied. If a transfer fails, the app stops the batch and attempts to restore missing cards to the old user when assignments can be verified. Cards already on the target are not cleared. Check both accounts against the original CSV and resolve any partial transfers manually before previewing again.

### CSV Import

- **Import Tab**: Drag and drop CSV files or click to browse
- **Provider Selection**: Choose authentication provider for imported users
- **Auto-Generation**: Enable automatic PIN/OTP generation for empty fields
- **Validation**: Review and edit data before uploading

### CSV Format

The CSV should contain columns for:

- `username` (required)
- `name` (optional)
- `email` (optional)
- `pin` (optional - will be auto-generated if empty)
- `otp` (optional - will be auto-generated if empty)

## Project Structure

```bash
src/
├── components/          # Reusable UI components
├── pages/              # Main application pages
├── services/           # API client and utilities
├── types/              # TypeScript type definitions
└── ...

src-tauri/
├── src/
│   ├── lib.rs          # Tauri commands and setup
│   ├── main.rs         # Application entry point
│   ├── safeq_api.rs    # SafeQ Cloud API client
│   └── settings.rs     # Configuration management
└── ...
```

## API Integration

The application integrates with SafeQ Cloud API endpoints:

- Account information
- Authentication providers
- User management (CRUD operations)
- PIN/OTP generation

## Security

- API keys are stored securely using Tauri's store plugin
- Settings file (`safeq-settings.json`) is gitignored
- No sensitive data is logged or exposed in the UI

## Contributing

1. Follow the existing code style and patterns
2. Add TypeScript types for new data structures
3. Update this README for any new features
4. Test both frontend and backend changes

## License

See LICENSE file for details.
