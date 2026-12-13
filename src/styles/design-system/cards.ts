/**
 * Animation presets for cards using framer-motion
 */
export const cardAnimations = {
  hover: {
    scale: 1.02,
    y: -2,
  },
  tap: {
    scale: 0.98,
  },
  stagger: {
    hidden: { opacity: 0, y: 20 },
    visible: (i: number) => ({
      opacity: 1,
      y: 0,
      transition: {
        delay: i * 0.1,
        duration: 0.4,
        ease: 'easeOut' as const,
      },
    }),
  },
};
