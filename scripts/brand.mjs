// Renders PNG app icons and the social preview from public/icon.svg and scripts/og.svg.
import sharp from 'sharp';

for (const size of [192, 512]) {
  await sharp('public/icon.svg', { density: 512 }).resize(size, size).png().toFile(`public/icon-${size}.png`);
}
await sharp('scripts/og.svg').resize(1200, 630).png({ palette: true }).toFile('public/og.png');
console.log('brand assets written');
