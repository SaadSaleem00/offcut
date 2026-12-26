# Offcut

Eighteen small tools for the jobs you want finished in twenty seconds. Open one, drop your file, save the result.

**[Open Offcut](https://offcut-seven.vercel.app)**

Your files are never uploaded. Everything runs in your own browser, so once a tool has loaded it even works with the Wi-Fi off. No account, no watermark.

![The Offcut home page](docs/home.png)

You can type what you need in your own words, like "jpg to pdf" or "how old am I", and the right tool comes up. Or drop a file and only the tools that can open it stay on screen.

## PDF

- **Images to PDF** puts photos and scans into one PDF, in the order you want.
- **Merge PDFs** joins several files into one. Drag them into order first.
- **Split a PDF** saves only the pages you tap, or every page as its own file.
- **Arrange pages** turns, moves and deletes pages.
- **Sign a PDF** lets you draw or type your signature and drag it into place.
- **PDF to images** saves pages as JPG or PNG, small for sharing or large for printing.

## Images

- **Compress images** shrinks JPG, PNG, WebP and iPhone HEIC photos, as many at once as you like.
- **Photo to exact KB** gets a photo under 20 KB, 50 KB or whatever limit an online form gives you. It can match the width and height too.
- **Resize or convert** changes the pixels or the file type.

## Text

- **Count words** counts words, characters, sentences and reading time, in Urdu as well as English.
- **Clean up text** fixes capitals, extra spaces, broken lines and duplicate lines.

## Everyday

- **Work out a percent** handles discounts, marks and price changes. Fill in the blanks and read the answer.
- **Find your exact age** gives years, months and days, and counts down to your next birthday.
- **Make a QR code** works for links, text and Wi-Fi. The codes don't expire.
- **Make a password** creates a strong one on your device and doesn't store it.

## Fun

- **Spin the wheel** picks a name from your list.
- **Test your typing** gives you 30 seconds and tells you your speed.
- **Flip or roll** is a coin and up to six dice.

## Good to know

Signing adds a picture of your signature, not a certified digital one. Password-protected PDFs need to be unlocked first. iPhone HEIC photos and TIFF scans open too, though the first one needs an internet connection.

## Run it yourself

```
npm install
npm run dev
```

Built with Astro, React, TypeScript and WebAssembly. HEIC photos are read with libheif (LGPL-3.0).
