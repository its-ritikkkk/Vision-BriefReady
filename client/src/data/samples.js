export const SAMPLE_REQUESTS = [
  {
    id: 'store',
    label: 'Vague Store Request',
    text: 'Need a modern website for my store by next month.',
  },
  {
    id: 'bakery',
    label: 'Bakery (With Exclusion)',
    text: 'Hi! Looking for a simple website for our bakery with 4 pages (Home, Menu, About, Contact) and a contact form. No payments needed right now. We have photos ready, and want it launched ASAP.',
  },
  {
    id: 'conflict',
    label: 'Conflicting Agency Lead',
    text: 'We need a single-page static website with 5 pages, user accounts, and a booking calendar built in Next.js. Budget is $400 and we need it by May 25, 2026. Copywriting is not ready yet.',
  },
];

export const SAMPLE_CONVERSATIONS = [
  {
    id: 'ecommerce-evolution',
    label: 'E-Commerce (Deferred Payment)',
    messages: [
      {
        id: 'msg-1',
        timestamp: 'Day 1 · 10:00 AM',
        text: 'Build an e-commerce website. It should support cash on delivery.',
      },
      {
        id: 'msg-2',
        timestamp: 'Day 1 · 2:30 PM',
        text: 'We also want online payments through Razorpay.',
      },
      {
        id: 'msg-3',
        timestamp: 'Day 2 · 9:15 AM',
        text: 'Actually, for the first release, we only want cash on delivery. Online payments can be added later.',
      },
    ],
  },
  {
    id: 'clinic-thread',
    label: 'Clinic (Modification & Conflict)',
    messages: [
      {
        id: 'msg-1',
        timestamp: 'Msg 1 · Email',
        text: 'We need a single-page website for our dental clinic with an appointment booking form. Budget is $1,000.',
      },
      {
        id: 'msg-2',
        timestamp: 'Msg 2 · WhatsApp',
        text: 'Actually, we updated to $1,600 for the budget and also need 4 pages (Home, Services, Doctors, Contact).',
      },
      {
        id: 'msg-3',
        timestamp: 'Msg 3 · Follow-up',
        text: 'Please keep the booking form and let us know how fast we can launch ASAP.',
      },
    ],
  },
];

export const DIMENSION_LABELS = {
  scope: 'Scope & Pages',
  features: 'Features & Logic',
  timeline: 'Timeline & Deadlines',
  budget: 'Budget & Pricing',
  technology: 'Technology & Hosting',
  assets: 'Content & Assets',
};
