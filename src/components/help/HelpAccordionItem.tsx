import React from 'react';

import { AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';

interface HelpAccordionItemProps {
  value: string;
  title: string;
  children: React.ReactNode;
}

const HelpAccordionTitle: React.FC<Pick<HelpAccordionItemProps, 'title'>> = ({ title }) => (
  <div className="flex items-center gap-3">
    {/* text-left: a title that wraps on a phone was centred (a button centres its text). */}
    <span className="paper-help-title font-semibold text-left">{title}</span>
  </div>
);

export const HelpAccordionItem: React.FC<HelpAccordionItemProps> = ({ value, title, children }) => {
  return (
    <AccordionItem value={value} className="paper-help-item border rounded-lg px-4">
      <AccordionTrigger className="hover:no-underline">
        <HelpAccordionTitle title={title} />
      </AccordionTrigger>
      <AccordionContent className="pt-2 pb-4">
        <div className="space-y-4 text-sm">{children}</div>
      </AccordionContent>
    </AccordionItem>
  );
};
