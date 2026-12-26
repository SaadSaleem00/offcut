export type Group = 'PDF' | 'Images' | 'Text' | 'Everyday' | 'Fun';
export type Tool = {
  slug: string;
  name: string;
  group: Group;
  /** What the tool opens. Tools without a kind need no file. */
  kind?: 'image' | 'pdf';
  hint: string;
  /** Other ways people ask for this. Used by the search box on the home page. */
  asks: string;
  title: string;
  description: string;
};

export const stock: Record<Group, string> = { PDF: 'white', Images: 'yellow', Text: 'salmon', Everyday: 'sky', Fun: 'pink' };

export const tools: Tool[] = [
  { slug: 'image-to-pdf', name: 'Images to PDF', group: 'PDF', kind: 'image', hint: 'Photos into one PDF', asks: 'jpg to pdf, png to pdf, photo to pdf, picture to pdf, jpeg to pdf, convert scan', title: 'Turn JPG and PNG images into a PDF', description: 'Put photos and scans into one PDF, in your order, without uploading them.' },
  { slug: 'merge-pdf', name: 'Merge PDFs', group: 'PDF', kind: 'pdf', hint: 'Join files into one', asks: 'combine pdf, join pdf, add pdf together', title: 'Merge PDFs in your browser', description: 'Join PDF files into one, in the order you choose, without uploading them.' },
  { slug: 'split-pdf', name: 'Split a PDF', group: 'PDF', kind: 'pdf', hint: 'Take out the pages you need', asks: 'extract pages from pdf, separate pdf, cut pdf, one page', title: 'Split a PDF or take out pages', description: 'Tap the pages you need and save them as a new PDF, without uploading anything.' },
  { slug: 'arrange-pdf', name: 'Arrange pages', group: 'PDF', kind: 'pdf', hint: 'Turn, move or delete pages', asks: 'rotate pdf, delete pages from pdf, remove page, reorder pdf, organize pdf, turn pdf', title: 'Rotate, reorder or delete PDF pages', description: 'Turn, move and delete PDF pages by hand, without uploading the file.' },
  { slug: 'sign-pdf', name: 'Sign a PDF', group: 'PDF', kind: 'pdf', hint: 'Draw or type your name', asks: 'signature on pdf, e sign document, esign, add signature', title: 'Sign a PDF in your browser', description: 'Draw or type your signature and place it on a PDF without uploading it.' },
  { slug: 'pdf-to-image', name: 'PDF to images', group: 'PDF', kind: 'pdf', hint: 'Every page as a JPG or PNG', asks: 'pdf to jpg, pdf to png, pdf to picture, pdf to photo, convert', title: 'Turn PDF pages into JPG or PNG images', description: 'Save each PDF page as a sharp image, without uploading the file.' },
  { slug: 'compress-image', name: 'Compress images', group: 'Images', kind: 'image', hint: 'Smaller files, same look', asks: 'reduce image size, make photo smaller, compress jpg, compress png, shrink picture, webp', title: 'Compress images in your browser', description: 'Make JPG, PNG and WebP images smaller without uploading them.' },
  { slug: 'image-to-kb', name: 'Photo to exact KB', group: 'Images', kind: 'image', hint: 'For forms with a size limit', asks: 'compress image to 20kb, compress image to 50kb, 100kb 200kb, passport photo size, signature resize, online form, application, exam', title: 'Compress a photo to 20 KB, 50 KB or any size', description: 'Get a photo or signature under the exact KB limit an online form asks for.' },
  { slug: 'resize-image', name: 'Resize or convert', group: 'Images', kind: 'image', hint: 'New width, height or file type', asks: 'resize image pixels, change image size, png to jpg, jpg to png, webp to jpg, webp to png, avif to jpg, convert image, dimensions', title: 'Resize or convert an image', description: 'Change the width, height or type of an image without uploading it.' },
  { slug: 'word-counter', name: 'Count words', group: 'Text', hint: 'Words, letters, reading time', asks: 'word counter, character count, letter count, essay length, how many words, sentences', title: 'Word and character counter', description: 'Count words, characters and sentences as you type. Your text never leaves this device.' },
  { slug: 'clean-text', name: 'Clean up text', group: 'Text', hint: 'Capitals, spaces, duplicate lines', asks: 'change case, uppercase to lowercase, capital letters, title case, remove extra spaces, remove line breaks, sort lines alphabetically, remove duplicate lines', title: 'Change case and clean up text', description: 'Fix capitals, spaces, line breaks and duplicate lines in one tap.' },
  { slug: 'percentage', name: 'Work out a percent', group: 'Everyday', hint: 'Discounts, marks, changes', asks: 'percentage calculator, percent off, discount calculator, marks percentage, increase decrease, tip', title: 'Percentage calculator', description: 'Fill in the blanks and get the answer at once. Discounts, marks and percent change.' },
  { slug: 'age', name: 'Find your exact age', group: 'Everyday', hint: 'Years, months and days', asks: 'age calculator, how old am i, date of birth, birthday countdown, days between, days until birthday', title: 'Age calculator', description: 'Your age in years, months and days, and how long until your next birthday.' },
  { slug: 'qr-code', name: 'Make a QR code', group: 'Everyday', hint: 'For links, text or Wi-Fi', asks: 'qr code generator, wifi qr, link to qr, barcode, create qr', title: 'QR code maker', description: 'Make a QR code for a link, text or Wi-Fi. It never expires and is not tracked.' },
  { slug: 'password', name: 'Make a password', group: 'Everyday', hint: 'Strong and never sent anywhere', asks: 'password generator, random password, strong password, secure', title: 'Strong password maker', description: 'Make a strong random password on your own device. It is never sent or saved.' },
  { slug: 'spin-the-wheel', name: 'Spin the wheel', group: 'Fun', hint: 'Let it pick a name', asks: 'wheel of names, random name picker, random choice, lucky draw, decide for me, giveaway, raffle', title: 'Spin the wheel to pick a name', description: 'Add names or choices, spin, and let the wheel decide.' },
  { slug: 'typing-test', name: 'Test your typing', group: 'Fun', hint: 'How fast in 30 seconds?', asks: 'typing speed test, wpm, words per minute, keyboard practice', title: '30-second typing test', description: 'Find your typing speed and accuracy in 30 seconds.' },
  { slug: 'coin-and-dice', name: 'Flip or roll', group: 'Fun', hint: 'A coin and up to six dice', asks: 'flip a coin, heads or tails, roll dice, dice roller, toss, random number, ludo', title: 'Flip a coin or roll dice', description: 'A fair coin and fair dice for when you have neither.' },
];

export const bySlug = (slug: string) => tools.find((t) => t.slug === slug)!;

/** What file pickers offer. HEIC and TIFF need their endings too, because Windows does not know their type. */
export const IMAGES = 'image/jpeg,image/png,image/webp,image/avif,image/bmp,image/gif,image/tiff,image/heic,image/heif,.heic,.heif,.tif,.tiff';
export const kindOf = (file: File): Tool['kind'] | null =>
  file.type === 'application/pdf' || /\.pdf$/i.test(file.name) ? 'pdf'
    : /^image\/(jpeg|png|webp|avif|bmp|gif|tiff|heic|heif)$/.test(file.type) || /\.(hei[cf]|tiff?)$/i.test(file.name) ? 'image'
    : null;
