import '@fontsource-variable/archivo/wdth.css';
import './globals.css';
import { Providers } from '@/components/app';
export const metadata = { title: 'Dibs: buy now, pay only if it bonds', description: 'Every coin has 2 hours to bond. If it doesn’t, your SOL comes back. Only the 1% trading fee is kept.' };
export const viewport = { themeColor: '#0C0D0E', colorScheme: 'dark', interactiveWidget: 'resizes-content' };
export default ({ children }) => <html lang="en"><body><Providers>{children}</Providers></body></html>;
