import { PaperDesktopHero, PaperMobileHero, PaperQuickLinks } from '@/components/home/PaperHero';

// The quiet paper hero: the phone hero, the phone quick links, then the desktop hero.
const HeroSection = () => (
  <div>
    <PaperMobileHero />
    <PaperQuickLinks />
    <PaperDesktopHero />
  </div>
);

export default HeroSection;
