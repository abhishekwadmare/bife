// After `vite build`. The site uses hash links (/bife/#/csh/lesson/3/A), so every page is
// served by index.html. A 404.html copy still catches old or mistyped links.
import { copyFileSync } from 'node:fs'

copyFileSync('dist/index.html', 'dist/404.html')
console.log('wrote dist/404.html')
