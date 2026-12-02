import React from 'react';
import { motion, AnimatePresence } from 'motion/react';

const EXPO_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const FadeReveal: React.FC<{
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}> = ({ children, delay = 0, y = 14, className = '' }) => (
  <motion.div
    initial={{ opacity: 0, y }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: 'some' }}
    transition={{ duration: 0.45, delay, ease: EXPO_EASE }}
    className={className}
  >
    {children}
  </motion.div>
);

export const StaggerGroup: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <motion.div
    initial="hidden"
    whileInView="visible"
    viewport={{ once: true, amount: 'some' }}
    variants={{
      hidden: {},
      visible: {
        transition: { staggerChildren: 0.06 },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

export const StaggerItem: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <motion.div
    variants={{
      hidden: { opacity: 0, y: 10 },
      visible: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.38, ease: EXPO_EASE },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

export const ViewTransitionShell: React.FC<{
  viewKey: string;
  children: React.ReactNode;
}> = ({ viewKey, children }) => (
  <AnimatePresence mode="wait" initial={false}>
    <motion.div
      key={viewKey}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18, ease: EXPO_EASE }}
    >
      {children}
    </motion.div>
  </AnimatePresence>
);

export const ExpandCollapse: React.FC<{
  open: boolean;
  children: React.ReactNode;
}> = ({ open, children }) => (
  <AnimatePresence initial={false}>
    {open && (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        transition={{ duration: 0.22, ease: EXPO_EASE }}
        className="overflow-hidden"
      >
        {children}
      </motion.div>
    )}
  </AnimatePresence>
);
