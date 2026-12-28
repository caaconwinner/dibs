import Link from 'next/link';
import { Board } from '@/components/board';
import { Mark } from '@/components/ui';
export default function Home() {
  return <main><section className="hero"><picture><source media="(max-width: 760px)" srcSet="/street-phone.jpg" /><img src="/street.jpg" alt="A lawn chair holding a shoveled parking spot at night. A SOL coin sits in it, and a cardboard sign says Dibs." width="2880" height="640" fetchPriority="high" /></picture>
      <div className="says"><h1><Mark /></h1><p className="motto">No bond, no pay.</p><p>Your SOL holds your spot for 2 hours. If the coin doesn’t bond, you take it back home. <Link href="/how">How it works</Link></p></div></section>
    <Board /></main>;
}
