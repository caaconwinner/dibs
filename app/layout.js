import '@fontsource-variable/plus-jakarta-sans';
import './globals.css';
import { Providers } from '@/components/app';
export const metadata = { title: 'Dibs: call dibs on a coin, pay only if it makes it', description: 'Every coin has 2 hours to migrate. If it doesn’t, your SOL comes back, minus the 1% trading fee.' };
export const viewport = { themeColor: '#8EC5F5', interactiveWidget: 'resizes-content' };
export default ({ children }) => <html lang="en"><body><Providers>{children}</Providers></body></html>;
