import '@fontsource-variable/overpass/wght.css';
import './globals.css';
import { Providers } from '@/components/app';
export const metadata = { title: 'Dibs: no bond, no pay', description: 'Every coin has 2 hours to bond. If it doesn’t, your SOL comes back. Only the 1% trading fee is kept.', twitter: { card: 'summary_large_image' } };
export const viewport = { themeColor: '#1B1C1F', colorScheme: 'dark', interactiveWidget: 'resizes-content' };
export default ({ children }) => <html lang="en"><body><Providers>{children}</Providers></body></html>;
