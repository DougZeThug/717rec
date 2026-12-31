import { Mail } from 'lucide-react';
import { Link } from 'react-router';

import { cn } from '@/lib/utils';
import { confirmLeavingClick } from '@/utils/unsavedChanges';

/** The two footer links share one style; it was written out twice. */
const footerLinkClasses =
  'inline-flex min-h-11 items-center transition-colors font-inter font-medium hover:text-foreground';

/** Explicit dimensions, so the logo reserves its space before it loads. */
const FooterLogo = () => (
  <div className="flex items-center" style={{ width: '40px', height: '40px', flexShrink: 0 }}>
    <img
      src="/images/logo/logo-717rec-96.webp"
      srcSet="/images/logo/logo-717rec-96.webp 96w, /images/logo/logo-717rec-192.webp 192w"
      sizes="40px"
      alt="717 Rec Logo"
      width={40}
      height={40}
      loading="lazy"
      decoding="async"
      className="size-10"
      style={{ width: '40px', height: '40px' }}
    />
  </div>
);

/** Two lines, with no dot and no icon, where they do not fit on one (large text, a small phone). */
const FooterContact = () => (
  <div className="text-center md:text-left w-full md:w-auto" style={{ minHeight: '24px' }}>
    <p className="text-sm flex items-center justify-center md:justify-start gap-2 font-inter transition-colors duration-300 text-muted-foreground @max-[18.5rem]:flex-col @max-[18.5rem]:gap-0">
      <Mail size={16} className="text-muted-foreground @max-[18.5rem]:hidden" />
      <a href="mailto:admin@717rec.com" className={footerLinkClasses}>
        <span>
          admin@
          <wbr />
          717rec.com
        </span>
      </a>
      <span aria-hidden="true" className="@max-[18.5rem]:hidden">
        ·
      </span>
      <Link to="/contact" onClick={confirmLeavingClick} className={footerLinkClasses}>
        Contact us
      </Link>
    </p>
  </div>
);

const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer
      className={cn(
        // The bottom padding keeps the copyright line clear of the phone tab bar.
        'relative border-t pt-4 pb-[calc(1rem+var(--bottom-nav-h))] transition-colors duration-300',
        // Quiet paper small print (src/styles/paper.css).
        'paper-footer bg-muted border-border'
      )}
      // minHeight still reserves the space against layout shift; the fixed
      // height clipped the taller links on a narrow phone.
      style={{ minHeight: '142px', contain: 'layout style' }}
    >
      <div className="@container max-w-7xl mx-auto px-4" style={{ minHeight: '110px' }}>
        <div
          className="flex flex-col md:flex-row items-center justify-between gap-4"
          style={{ minHeight: '56px' }}
        >
          <FooterLogo />
          <FooterContact />
        </div>

        <div
          className={cn(
            'mt-3 text-center font-inter transition-colors duration-300',
            'text-muted-foreground',
            // Paper prints the line in mono caps, which needs the smaller size
            // to fit a phone on one line.
            'text-[0.7rem]'
          )}
        >
          &copy; {currentYear} 717REC
        </div>
      </div>
      {/* The footer's last pixel. On Home the floating install button shows
          only while this is on screen (useInstallButtonClearance). The footer's
          `contain: layout` makes it the box this sits at the bottom of. */}
      <span
        aria-hidden="true"
        data-install-clear-anchor=""
        className="absolute bottom-0 left-0 h-px w-px"
      />
    </footer>
  );
};

export default Footer;
