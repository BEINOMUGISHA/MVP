/**
 * The published legal documents.
 *
 * The privacy policy and the terms of service are not decoration: both stores
 * refuse a listing whose privacy policy address answers with anything other
 * than the policy itself, and the platform's own sign-up asks the customer to
 * agree to the terms. So the copy lives here, in one place, and the website
 * publishes exactly what the store listing promises.
 *
 * The structure is deliberately small. A section has a heading, some
 * paragraphs, some bullets and, in one place, a table. That is all the two
 * documents need, and a structure this plain cannot drift away from the copy
 * in `apps/mobile/store/`, which is checked by a test.
 */

/** One block of a legal section. */
export type LegalBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] };

/** One numbered section of a legal document. */
export interface LegalSection {
  /** The section's number and title, as it reads in the published page. */
  heading: string;
  /** The blocks that make up the section, in order. */
  blocks: LegalBlock[];
}

/** A published legal document. */
export interface LegalDocument {
  /** The document's title. */
  title: string;
  /** The short summary shown under the title. */
  summary: string;
  /** The date the document was last changed, in `en-GB` form. */
  lastUpdated: string;
  /** The sections, in the order they are published. */
  sections: LegalSection[];
}

/**
 * The privacy policy.
 *
 * It matches `apps/mobile/store/privacy-policy.md`, which is the copy the
 * store listing carries.
 */
export const PRIVACY_POLICY: LegalDocument = {
  title: 'Privacy policy',
  summary:
    'What WEB INFO-NET collects, why it collects it, and what you can do about it. It covers the website, the mobile application and the agency workspace, because they are the same platform.',
  lastUpdated: '8 December 2026',
  sections: [
    {
      heading: '1. The short version',
      blocks: [
        {
          kind: 'bullets',
          items: [
            '**Browsing is free and anonymous.** You can search and look at photographs without an account. We do not ask you to sign in, and we do not set a cookie that identifies you, to do either.',
            '**An account is needed only** to save listings, to buy a viewing pass, to book a viewing, or to reach a tenancy.',
            '**We never sell your data.** It is not shared with advertisers, and there are no third-party advertising trackers in the application.',
            '**Your financial and identity details stay on the server.** They are not carried in the mobile application bundle, and they are not written into error reports.',
          ],
        },
      ],
    },
    {
      heading: '2. What we collect',
      blocks: [
        {
          kind: 'paragraph',
          text: '**If you browse without an account**',
        },
        {
          kind: 'paragraph',
          text: 'The server records that a page was viewed — which property, and when — so the platform can show a "recently viewed" rail to people who are signed in and can show agents how their listings are performing. These records are about the property, not about you. No account, no email address, no device identifier.',
        },
        { kind: 'paragraph', text: '**If you create an account**' },
        {
          kind: 'bullets',
          items: [
            '**Your name, email address and phone number** — so we can identify you, sign you in, and reach you about a viewing you have booked.',
            '**A hashed password.** The password itself is never stored. What is stored is a salted, stretched hash, and it is stretched with a pepper that only the deployment holds.',
            '**A verification code**, if you are asked to verify your account or your phone number. The code is stored only while it is valid.',
          ],
        },
        { kind: 'paragraph', text: '**If you book a viewing**' },
        {
          kind: 'bullets',
          items: [
            'The property, the agent and the time you chose.',
            'The fact that a viewing pass was bought, and the movement of every credit on it.',
            'Your phone number, so the agent can call you about the viewing, and the exact address of the property, released to you once the viewing is confirmed.',
          ],
        },
        { kind: 'paragraph', text: '**If you are an agency**' },
        {
          kind: 'bullets',
          items: [
            "Your agency's details, the properties it has been given, its landlords, its leases, its customers and its money.",
            'The name, email address and role of every member of the agency.',
            'The records of the commissions the agency has earned.',
          ],
        },
        { kind: 'paragraph', text: '**If you are a landlord**' },
        {
          kind: 'bullets',
          items: ['Your name, contact details, and the properties you own.'],
        },
        { kind: 'paragraph', text: '**If you are a tenant**' },
        {
          kind: 'bullets',
          items: [
            'Your name, contact details, your tenancy, your rent, your invoices and your arrears.',
          ],
        },
        { kind: 'paragraph', text: '**If you are a platform administrator**' },
        {
          kind: 'paragraph',
          text: 'Your account, the actions you take, and an audit record of them. The audit record is written by the platform, not by you, and it cannot be edited.',
        },
        { kind: 'paragraph', text: '**Payment records**' },
        {
          kind: 'bullets',
          items: [
            'Which payment provider was used, the reference the provider gave, the amount, the currency, and whether it settled.',
            '**We never store your card number, your PIN, your CVV or your full bank account details.** A card is opened on the provider’s own secure page, and a bank transfer is paid into an account the platform names. The platform receives only a reference and a confirmation.',
          ],
        },
        { kind: 'paragraph', text: '**Error monitoring**' },
        {
          kind: 'paragraph',
          text: 'When something breaks, the platform records the failure so it can be fixed. **Before the record leaves the server, everything that identifies a person is removed**: names, email addresses, phone numbers, addresses, coordinates, session tokens, one-time codes, card numbers and bank account numbers. What is kept is the stack trace, the release and the route.',
        },
      ],
    },
    {
      heading: '3. What we do not do',
      blocks: [
        {
          kind: 'bullets',
          items: [
            'We do not sell, rent or trade your data.',
            'We do not use third-party advertising trackers.',
            'We do not collect your contacts, your photographs, your location or your microphone. The mobile application holds no runtime permission for any of them.',
            'We do not sell access to the exact address of a listing. The address of a home is released only to somebody with a confirmed viewing, and to the agency that represents the property.',
          ],
        },
      ],
    },
    {
      heading: '4. Who can see your data',
      blocks: [
        {
          kind: 'table',
          head: ['Your data', 'Who can see it'],
          rows: [
            ['Listings and photographs', 'Everyone.'],
            ['Your account', 'You, and an administrator of the platform, for support.'],
            [
              'Your viewings',
              'You, the agent who is showing the property, and the agency that owns it.',
            ],
            ['A tenancy', 'You, your landlord, and the agency that manages it.'],
            ["An agency's records", "The agency's own staff. **No other agency can reach them.**"],
            ['Platform-wide figures', 'Platform staff.'],
          ],
        },
        {
          kind: 'paragraph',
          text: 'The boundary between agencies is enforced by the backend. A member of one agency cannot read another agency’s data by guessing an identifier, by changing a request, or by being signed in.',
        },
      ],
    },
    {
      heading: '5. How long we keep it',
      blocks: [
        {
          kind: 'bullets',
          items: [
            '**Account data** — until you close your account, and then for as long as the law requires us to keep a financial record.',
            '**Listings and their photographs** — until the agency removes them, plus a short period afterwards.',
            '**Payment records** — for the period the tax and accounting rules require.',
            '**Viewing records** — for a period that lets us investigate a dispute.',
            '**Audit records** — for the period the platform’s governance requires.',
            '**Error reports** — a short rolling period.',
          ],
        },
      ],
    },
    {
      heading: '6. Your rights',
      blocks: [
        {
          kind: 'bullets',
          items: [
            '**Ask what we hold.** Write to <support@webinfo-net.ug> and we will tell you.',
            '**Ask us to correct it.** If something is wrong, we will fix it.',
            '**Ask us to delete it.** Close your account and we will delete or anonymise the personal data we hold, keeping only the records we are legally required to keep.',
            '**Ask us to stop using it.** Tell us and we will stop.',
          ],
        },
        {
          kind: 'paragraph',
          text: 'Write to <support@webinfo-net.ug>. We answer within five working days.',
        },
      ],
    },
    {
      heading: '7. Cookies',
      blocks: [
        {
          kind: 'paragraph',
          text: 'The website sets one cookie: the session cookie, which keeps you signed in. It is an opaque random string, it holds nothing readable, and it is removed when you sign out. There are no advertising cookies and no cross-site tracking cookies.',
        },
      ],
    },
    {
      heading: '8. Children',
      blocks: [
        {
          kind: 'paragraph',
          text: 'The platform is not for children under 16, and it does not knowingly collect anything from them.',
        },
      ],
    },
    {
      heading: '9. Changes to this policy',
      blocks: [
        {
          kind: 'paragraph',
          text: 'If this policy changes, the date at the top changes too, and the material changes are announced in the platform’s release notes.',
        },
      ],
    },
    {
      heading: '10. Contact',
      blocks: [
        {
          kind: 'paragraph',
          text: 'WEB INFO-NET — <support@webinfo-net.ug> — https://webinfo-net.ug/support',
        },
      ],
    },
  ],
};

/**
 * The terms of service.
 *
 * It describes the platform as it actually behaves: browsing without an
 * account, a viewing pass that holds a number of credits, a booking that
 * reserves one of them, and an agency subscription that governs what the
 * agency's own members may do.
 */
export const TERMS_OF_SERVICE: LegalDocument = {
  title: 'Terms of service',
  summary:
    'The rules that govern the use of WEB INFO-NET: what the platform promises, what it charges for, what it asks of you, and how a dispute is settled.',
  lastUpdated: '8 December 2026',
  sections: [
    {
      heading: '1. About these terms',
      blocks: [
        {
          kind: 'paragraph',
          text: 'These terms are the agreement between you and WEB INFO-NET when you use the website or the mobile application. By creating an account, or by buying a viewing pass, you accept them.',
        },
        {
          kind: 'paragraph',
          text: 'A **landlord, tenant, agent or agency** that uses the platform to manage property accepts these terms as well, and the agency’s own customers are bound by the agency’s terms, not by these.',
        },
        {
          kind: 'paragraph',
          text: 'The privacy policy is part of these terms. It says what the platform collects and who may see it.',
        },
      ],
    },
    {
      heading: '2. Browsing is free and needs no account',
      blocks: [
        {
          kind: 'paragraph',
          text: 'You may search the marketplace, read the listing details and look at the photographs without an account and without paying.',
        },
        {
          kind: 'paragraph',
          text: 'An account is needed only to save listings, to buy a viewing pass, to book a viewing, or to reach a tenancy or a landlord portfolio.',
        },
      ],
    },
    {
      heading: '3. Accounts',
      blocks: [
        {
          kind: 'bullets',
          items: [
            'You must give a real email address and a real phone number, and you must keep them working, because the platform reaches you about a viewing through them.',
            'You are responsible for what happens under your account. Keep your password to yourself.',
            'You must be at least 16 years old to hold an account.',
            'Tell us at once if you think somebody else is using your account.',
            'We may suspend an account that is used to mislead, to harass, to list a property the person does not control, or to attempt to reach another agency’s records.',
          ],
        },
      ],
    },
    {
      heading: '4. Viewing passes and credits',
      blocks: [
        {
          kind: 'paragraph',
          text: 'A viewing pass is a bundle of **credits**. One credit is one viewing at one property. The pass carries the number of credits, the price paid and the date it runs out.',
        },
        {
          kind: 'bullets',
          items: [
            '**A credit is spent when a viewing is confirmed, not when it is booked.** The credit is reserved when you book and taken when the viewing is confirmed or attended.',
            '**A cancelled viewing gives its credit back** when the cancellation is eligible — the agency cancels, the property becomes unavailable, or the platform cancels. A credit is returned to the pass and can be used again before the pass runs out.',
            '**A credit that is not used does not become cash.** A pass that has run out cannot be used, and the unused credits are not refunded, because the time to use them has passed.',
            '**A pass that is refunded** is dead: its remaining credits are withdrawn, and it cannot be used again.',
            'Credits are not transferable to another person, and they are not cashable.',
          ],
        },
        {
          kind: 'paragraph',
          text: 'The price of a pass, and the number of credits it carries, are shown before you pay. The amount charged is the amount shown on the listing or on the pass — the platform does not change it after you have asked to pay.',
        },
      ],
    },
    {
      heading: '5. Bookings, viewing fees and cancellations',
      blocks: [
        {
          kind: 'paragraph',
          text: 'A viewing booking costs **UGX 5,000**, payable by mobile money. The platform confirms the viewing and issues its access code only after the payment provider confirms settlement. The exact address and directions are then available until the end of the booked slot.',
        },
        {
          kind: 'bullets',
          items: [
            'You choose a slot from the times the agent has published, and the platform holds that slot while the payment settles.',
            'If the payment does not settle, the slot is released back to the agency. You are not charged for a viewing that did not take place.',
            'You may cancel or move a booking through the platform. The rules about credits and refunds in section 4 apply to those changes.',
            'A viewing fee that has settled is not refunded merely because you did not attend. The fee holds the appointment time for you.',
            'The platform may cancel a booking where the property is withdrawn, the agency cancels, or the platform has to correct the listing.',
          ],
        },
        {
          kind: 'paragraph',
          text: 'You show the reference code the platform gives you when you arrive. The code is what releases the directions and the exact address, and it belongs to you and to the agency for that viewing only.',
        },
      ],
    },
    {
      heading: '6. What the platform does with a listing',
      blocks: [
        {
          kind: 'bullets',
          items: [
            'The platform publishes the listings an agency gives it. It does not visit the property and it does not guarantee that a listing is accurate.',
            'The agency that published a listing is the party that stands behind it. If the rent, the deposit, the availability or the description is wrong, the claim is against that agency.',
            'The platform may withdraw a listing that breaks these terms, that misleads, or that someone has complained about and that it cannot resolve.',
            'The platform keeps a copy of the audit trail of who changed a listing and when.',
          ],
        },
      ],
    },
    {
      heading: '7. Agencies, subscriptions and commissions',
      blocks: [
        {
          kind: 'paragraph',
          text: 'An agency publishes listings, manages its landlords and tenants, and pays for a **subscription**. The subscription says which plan the agency is on, what it may do and what it costs.',
        },
        {
          kind: 'bullets',
          items: [
            'A subscription that has run out puts the agency’s workspace into a read-only state. Its listings stay published, but it cannot add new work, and its workflows stop.',
            'A plan that limits the number of listings, staff or properties is enforced by the platform. The limit is on the plan and not on the agency’s judgement.',
            'A commission on a completed transaction is calculated by the platform from the agency’s own rate and the transaction’s own amount, and is shown to the agency before it is settled.',
            'The agency’s members may only reach the agency’s records. A member of one agency cannot read another agency’s data.',
          ],
        },
      ],
    },
    {
      heading: '8. Landlords and tenants',
      blocks: [
        {
          kind: 'bullets',
          items: [
            'A landlord sees the properties the agency has recorded for them, and the rent and arrears on them.',
            'A tenant sees their own tenancy, their own rent and their own invoices. They do not see another tenant’s.',
            'A tenancy agreement, a lease and a rent invoice are records of the platform. They are evidence of what the parties agreed, and the platform keeps them for as long as the law requires.',
            'The platform does not decide a dispute between a landlord and a tenant. It records the documents and notifies the agency, which is the party that manages the tenancy.',
          ],
        },
      ],
    },
    {
      heading: '9. Payment',
      blocks: [
        {
          kind: 'bullets',
          items: [
            'The platform accepts the payment providers listed at the point of payment. A card is entered on the provider’s own secure page; the platform never sees the card number.',
            'A **sandbox** payment is a test. It moves no money, it is labelled as one everywhere it appears, and it does not buy anything.',
            'Where the platform is in a sandbox mode, the services that need a live provider do not work, and the platform says so rather than pretending.',
            'A payment that settles issues the credits it bought **once**. If the same payment confirmation arrives twice, it does not buy two passes.',
            'Prices are shown in Ugandan shillings unless a listing says otherwise.',
          ],
        },
      ],
    },
    {
      heading: '10. Your responsibilities',
      blocks: [
        {
          kind: 'bullets',
          items: [
            'Give true information. A false listing, a false identity document or a false identity costs other people money and time.',
            'Do not use the platform to reach a property or a record you are not entitled to reach.',
            'Do not attempt to interfere with the platform, with its data, or with another user’s account.',
            'Do not publish a photograph that you do not have the right to publish.',
          ],
        },
      ],
    },
    {
      heading: '11. Availability, changes and ending the agreement',
      blocks: [
        {
          kind: 'paragraph',
          text: 'The platform is provided as it is. It may be unavailable for maintenance, and a maintenance window may interrupt a service. The platform may change these terms, and the date at the top changes when it does.',
        },
        {
          kind: 'bullets',
          items: [
            'You may close your account at any time. Closing it stops your use of the platform and starts the deletion described in the privacy policy.',
            'The platform may end or suspend an account that breaks these terms, that misleads another user, or that is used to cause harm.',
            'Where the platform ends the agreement for a reason other than your breach, the credits that have been paid for and not used are refunded.',
          ],
        },
      ],
    },
    {
      heading: '12. Liability',
      blocks: [
        {
          kind: 'paragraph',
          text: 'Nothing in these terms excludes a liability that cannot lawfully be excluded. Subject to that:',
        },
        {
          kind: 'bullets',
          items: [
            'The platform’s liability for a listing is limited to the loss caused by the platform’s own breach of these terms.',
            'The platform is not liable for a listing that is inaccurate, for a property that is not as described, or for a dispute between an agency and its customer. Those are the agency’s to answer for.',
            'The platform is not liable for a loss that was not caused by the platform’s breach, or that the platform could not reasonably have foreseen.',
            'Nothing here limits the platform’s duty to keep your financial and identity data secure.',
          ],
        },
      ],
    },
    {
      heading: '13. Disputes and the law',
      blocks: [
        {
          kind: 'paragraph',
          text: 'If something has gone wrong, write to <support@webinfo-net.ug> first. Most problems are a missing payment, a viewing that needs moving, or a listing that needs correcting, and they are settled there.',
        },
        {
          kind: 'paragraph',
          text: 'These terms are governed by the laws of Uganda, and the courts of Uganda have jurisdiction over a dispute that arises from them.',
        },
      ],
    },
    {
      heading: '14. Contact',
      blocks: [
        {
          kind: 'paragraph',
          text: 'WEB INFO-NET — <support@webinfo-net.ug> — https://webinfo-net.ug/support',
        },
      ],
    },
  ],
};
