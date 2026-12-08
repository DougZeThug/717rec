import { Calendar, History, Trophy, UserPlus, Users } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import SnowtopText from '@/components/typography/SnowtopText';
import { Button } from '@/components/ui/button';
import { useSeasonalTheme } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

interface NavButtonProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  className?: string;
}

const NavButton: React.FC<NavButtonProps> = ({ to, icon, label, className }) => (
  <Link
    to={to}
    className={cn(
      'flex items-center gap-2.5 px-4 py-3.5 rounded-xl font-semibold text-sm text-white',
      'transition duration-200 active:scale-[0.97] shadow-xs',
      className
    )}
  >
    {icon}
    {label}
  </Link>
);

// Desktop hero call-to-action buttons
const HeroCtaButtons: React.FC<{ shouldApplyWinter: boolean }> = ({ shouldApplyWinter }) => (
  <div className="flex flex-wrap gap-4 justify-center items-center w-full max-w-2xl mx-auto">
    <Button asChild size="lg" className="gap-2">
      <Link to="/join">
        <UserPlus size={20} aria-hidden />
        Join the League
      </Link>
    </Button>
    <Button
      asChild
      size="lg"
      variant="blueOrange"
      className={cn('flex items-center gap-2', shouldApplyWinter && 'btn-winter-primary')}
    >
      <Link to="/stats" className="flex items-center gap-2">
        <Trophy size={20} className="shrink-0" />
        View Standings
      </Link>
    </Button>
    <Button
      asChild
      size="lg"
      variant="blueOrange"
      className={cn(
        'flex items-center gap-2',
        shouldApplyWinter
          ? 'btn-winter-secondary'
          : 'bg-white/20 backdrop-blur-xs hover:bg-white/30 text-white'
      )}
    >
      <Link to="/schedule" className="flex items-center gap-2">
        <Calendar size={20} className="shrink-0" />
        See Schedule
      </Link>
    </Button>
  </div>
);

const DesktopHeroLogo: React.FC = () => (
  <div className="flex justify-center mb-6" style={{ contain: 'layout' }}>
    <img
      src="/lovable-uploads/59ad55fe-8358-4e10-8e93-3e13a6a46a58.png"
      alt="717REC cornhole league logo"
      width={96}
      height={96}
      fetchPriority="high"
      loading="eager"
      decoding="sync"
      className="h-24 w-auto max-w-full transition duration-200 drop-shadow-xs"
    />
  </div>
);

const SR_TAGLINE = <span className="sr-only"> — Lancaster&apos;s Premier Cornhole League</span>;

/** The mobile "717Rec" title: a level-1 heading for screen readers, not a real <h1>. */
const MobileHeroTitle: React.FC<{ shouldApplyWinter: boolean }> = ({ shouldApplyWinter }) =>
  shouldApplyWinter ? (
    <div role="heading" aria-level={1}>
      <SnowtopText
        as="span"
        className="block text-xl uppercase tracking-wide font-normal mb-0.5 leading-tight text-white"
      >
        <>
          717Rec
          {SR_TAGLINE}
        </>
      </SnowtopText>
    </div>
  ) : (
    // Only one real <h1> tag per page: the desktop hero owns it. This
    // mobile copy keeps level-1 heading semantics for screen readers.
    <div
      role="heading"
      aria-level={1}
      className="text-xl font-bebas uppercase tracking-wide font-normal mb-0.5 leading-tight text-white"
    >
      717Rec
      {SR_TAGLINE}
    </div>
  );

/** Mobile: compact card hero. */
const MobileHero: React.FC<{ shouldApplyWinter: boolean }> = ({ shouldApplyWinter }) => (
  <section
    className={cn(
      // pt-4, not safe-area + 16px: the navbar above already pads the notch.
      'md:hidden mx-3 mt-2 pt-4 rounded-2xl overflow-hidden relative',
      shouldApplyWinter
        ? 'hero-winter'
        : 'bg-gradient-to-br from-[#0f2647] via-cornhole-navy to-[#1d3761]'
    )}
  >
    <div className="relative z-10 flex flex-col items-center text-center px-4 pb-4 pt-2">
      <img
        src="/lovable-uploads/59ad55fe-8358-4e10-8e93-3e13a6a46a58.png"
        alt="717REC cornhole league logo"
        width={64}
        height={64}
        fetchPriority="high"
        loading="eager"
        decoding="sync"
        className="h-12 w-auto max-w-full drop-shadow-xs mb-1.5"
      />
      <MobileHeroTitle shouldApplyWinter={shouldApplyWinter} />
      <p
        className={cn(
          'text-sm font-sans font-light italic',
          shouldApplyWinter ? 'text-cyan-100/90' : 'text-white/80'
        )}
      >
        Where Bags Fly and Beers Flow.
      </p>
      <Button asChild className="mt-4 gap-2 w-full">
        <Link to="/join">
          <UserPlus size={18} aria-hidden />
          Join the League
        </Link>
      </Button>
    </div>
  </section>
);

/** Mobile: 2x2 nav grid. */
const MobileNavGrid: React.FC = () => (
  <div className="md:hidden grid grid-cols-2 gap-2.5 mx-3 mt-2.5">
    <NavButton
      to="/stats"
      icon={<Trophy size={18} />}
      label="Standings"
      className="bg-cornhole-navy hover:bg-cornhole-navy/80"
    />
    <NavButton
      to="/schedule"
      icon={<Calendar size={18} />}
      label="Full Schedule"
      className="bg-cornhole-navy hover:bg-cornhole-navy/80"
    />
    <NavButton
      to="/history"
      icon={<History size={18} />}
      label="History"
      className="bg-slate-600 hover:bg-slate-700"
    />
    <NavButton
      to="/teams"
      icon={<Users size={18} />}
      label="Teams"
      className="bg-cornhole-navy/80 hover:bg-cornhole-navy"
    />
  </div>
);

/** The desktop "717Rec" title: the page's one real <h1>. */
const DesktopHeroTitle: React.FC<{ shouldApplyWinter: boolean }> = ({ shouldApplyWinter }) =>
  shouldApplyWinter ? (
    <SnowtopText
      as="h1"
      className="text-5xl lg:text-6xl uppercase tracking-wide font-normal mb-2 leading-tight lg:leading-none"
    >
      <>
        717Rec
        {SR_TAGLINE}
      </>
    </SnowtopText>
  ) : (
    <h1 className="text-5xl lg:text-6xl font-bebas uppercase tracking-wide font-normal mb-2 leading-tight lg:leading-none text-white">
      717Rec
      {SR_TAGLINE}
    </h1>
  );

/** Desktop: original full-width hero. */
const DesktopHero: React.FC<{ shouldApplyWinter: boolean }> = ({ shouldApplyWinter }) => (
  <section
    className={cn(
      'hidden md:block text-white py-16 px-4 transition-all duration-200 relative',
      shouldApplyWinter
        ? 'hero-winter icicle-trim'
        : 'bg-gradient-to-br from-[#0f2647] via-cornhole-navy to-[#1d3761]'
    )}
  >
    <div className="absolute inset-0 -z-10 opacity-30 bg-gradient-to-b from-black/5 to-transparent" />

    <div className="max-w-6xl mx-auto text-center flex flex-col items-center font-sans relative z-10">
      <DesktopHeroLogo />
      <DesktopHeroTitle shouldApplyWinter={shouldApplyWinter} />
      <p
        className={cn(
          'text-2xl mb-8 max-w-2xl mx-auto font-sans font-light italic',
          shouldApplyWinter ? 'text-cyan-100/90' : 'text-white/90'
        )}
      >
        Where Bags Fly and Beers Flow.
      </p>

      <HeroCtaButtons shouldApplyWinter={shouldApplyWinter} />
    </div>
  </section>
);

const HeroSection = () => {
  const { shouldApplyWinter } = useSeasonalTheme();

  return (
    <div>
      <MobileHero shouldApplyWinter={shouldApplyWinter} />
      <MobileNavGrid />
      <DesktopHero shouldApplyWinter={shouldApplyWinter} />
    </div>
  );
};

export default HeroSection;
