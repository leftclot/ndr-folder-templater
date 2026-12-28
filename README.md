# ndr Folder Templater

A lightweight and free one-click folder creator with customizable folder structure. For Windows 11 and macOS.
Also available as app files on 🟪 https://leftclot.gumroad.com/

![Dark mode](docs/dark.png)

## Download

Get the latest version from [Releases](https://github.com/leftclot/ndr-folder-templater/releases/latest).

| | File | First launch |
| --- | --- | --- |
| Windows | `win.exe` (installer) or `win.zip` (no install) | If Windows warns you: **More info** > **Run anyway** |
| macOS | `mac.dmg` | If macOS blocks it: **System Settings** > **Privacy & Security** > **Open Anyway** |

The warnings appear because the app isn't code signed.

## Use

1. Pick a template and edit its folders.
2. Type a **New folder name** and click **Location** to choose where it goes.
3. Click **Create Project Folder**, or **Create subfolders only** to skip the parent folder.

If a folder already exists, you choose:

- **Cancel**: nothing changes.
- **Create & Overwrite**: the old folder goes to the Recycle Bin or Trash.
- **Create with extension**: the new folder gets `_1` on the end.

![Popup when a folder already exists](docs/popup.png)

![Light mode](docs/light.png)

## Build it yourself

Needs Node.js 22 or newer.

```
npm install
npm start
npm run dist
```

[What's new](CHANGELOG.md)
