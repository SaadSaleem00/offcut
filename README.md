# Offcut

Thirty-four small tools for the jobs you want finished in twenty seconds. Open one, drop your file, save the result.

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
- **Compress a PDF** shrinks the pictures inside and leaves the text sharp.
- **Lock a PDF** puts a password on it.
- **Unlock a PDF** saves a copy without the password, as long as you know it.
- **Watermark a PDF** prints DRAFT, your name or any other words across the pages.
- **Number the pages** adds page numbers where you want them. It can skip the cover.
- **Crop a PDF** trims the margins, on every page or one at a time.
- **PDF to text** pulls out the words so you can copy them.
- **Black out a PDF** covers private details and removes what was underneath.

## Images

- **Compress images** shrinks JPG, PNG, WebP and iPhone HEIC photos, as many at once as you like.
- **Photo to exact KB** gets a photo under 20 KB, 50 KB or whatever limit an online form gives you. It can match the width and height too.
- **Resize an image** changes the width and height.
- **Crop or turn a photo** cuts it to any shape, and turns or flips it.
- **Change photo type** turns iPhone HEIC photos into JPG, or converts between JPG, PNG and WebP. Do a whole batch at once.
- **Blur part of a photo** hides faces, number plates or names.

## Text

- **Count words** counts words, characters, sentences and reading time, in Urdu as well as English.
- **Clean up text** fixes capitals, extra spaces, broken lines and duplicate lines.
- **Compare two texts** marks every word that was added or removed.

## Everyday

- **Work out a percent** handles discounts, marks and price changes. Fill in the blanks and read the answer.
- **Find your exact age** gives years, months and days, and counts down to your next birthday.
- **Make a QR code** works for links, text and Wi-Fi. The codes don't expire.
- **Make a password** creates a strong one on your device and doesn't store it.
- **Convert units** covers length, weight, temperature, area, volume and speed, with marla, kanal and tola too.
- **Work out a loan** shows the monthly payment and how much of it is interest.
- **Check your BMI** works in kilos or pounds.
- **Count the days** between two dates, or add days to a date.

## Fun

- **Spin the wheel** picks a name from your list.
- **Test your typing** gives you 30 seconds and tells you your speed.
- **Flip or roll** is a coin and up to six dice.

## Good to know

Signing adds a picture of your signature, not a certified digital one. Locked PDFs need to go through Unlock a PDF first. PDF to text can't read scans, because a scan is a picture of the words. iPhone HEIC photos and TIFF scans open too, though the first one needs an internet connection.

## Run it yourself

```
npm install
npm run dev
```

Built with Astro, React, TypeScript and WebAssembly. HEIC photos are read with libheif (LGPL-3.0).
