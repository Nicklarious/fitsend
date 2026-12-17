# FitSend

A Chromium **add-on**, not a Mac app. It is not a “drop your file here” window.

When you attach a file in Gmail, Outlook, Opera, Discord, or another site, FitSend **checks** the size and type:

- Already under the cap → leave it alone
- Picture over the cap → shrink it (JPEG, same aspect). It does not zip photos
- Ordinary document over the cap → a complete zip
- Already packed (zip, mp4, pdf, Office) and still over → it will not fake a zip

It uses the fastest complete method that still fits, then stops. It never keeps a half-written file.

Caps: Gmail aims 19 MB (advertised 25 MB, because email encoding), Outlook aims 18 MB, Discord 10 MB. Other sites use the Options cap.

FitSend does not log into Gmail or Outlook. Attach in the real tab. The add-on only rewrites the file you picked.

## Install (Chrome, Edge, Opera GX)

1. Open `chrome://extensions`, `edge://extensions`, or `opera://extensions`.
2. Turn on **Developer mode**.
3. **Load unpacked** and pick this folder (the one with `manifest.json`).

There is no drop window. Use the site’s Attach / paperclip control. A small toast reports what it did.

Toolbar icon opens the other-sites cap. Gmail, Outlook, and Discord stay built in.

Do not email this folder. Gmail blocks `.js` attachments. Clone or download the zip from GitHub instead.

## See also

- https://github.com/Nicklarious/pulseclick
- https://github.com/Nicklarious/pulsereplay
- https://github.com/Nicklarious/framelock
- https://github.com/Nicklarious/cookie-save
- https://github.com/Nicklarious/locked-drive-format

## License

MIT. Copyright (c) 2026 Nicklarious.
