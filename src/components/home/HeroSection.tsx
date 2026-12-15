import { PaperDesktopHero, PaperMobileHero } from '@/components/home/PaperHero';

// The quiet paper hero: the phone hero, then the desktop hero.
const HeroSection = () => (
  <div>
    <PaperMobileHero />
    <PaperDesktopHero />
  </div>
);

export default HeroSection;
