import '@fontsource-variable/plus-jakarta-sans';
import './globals.css';
import { Providers } from '@/components/app';
export const metadata = { title: 'Dibs: call dibs on a coin, pay only if it makes it', description: 'Every coin has 2 hours to migrate. If it doesn’t, your SOL comes back, minus the 1% trading fee.' };
export const viewport = { themeColor: [{ media: '(prefers-color-scheme: light)', color: '#8EC5F5' }, { media: '(prefers-color-scheme: dark)', color: '#07111D' }], interactiveWidget: 'resizes-content' };
// set before the first paint, so a dark page never flashes white
const early = "let t;try{t=localStorage.getItem('dibs-theme')}catch{}document.documentElement.dataset.theme=t==='dark'||t==='light'?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'";
export default ({ children }) => <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: early }} /></head><body><Providers>{children}</Providers></body></html>;
