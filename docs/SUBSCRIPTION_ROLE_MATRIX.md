# Subscription role matrix

| Account or role | Billing responsibility | Entitlement source | Expired experience |
| --- | --- | --- | --- |
| Agency owner | Primary billing administrator; can select, pay, renew and review agency billing | The agency's subscription | Can open billing and support; commercial writes are blocked |
| Agency administrator with `subscription:manage` | May manage billing only when explicitly granted | The agency's subscription | Same billing access as granted by permission |
| Agency admin, manager, property manager, agent and other active employees | No individual subscription purchase | Inherit the selected agency's subscription | Restricted features stop; staff are directed to the owner/billing administrator |
| Multi-agency member | No global user lock | Evaluated independently per agency membership | A lapsed agency does not revoke another agency's valid entitlement |
| Platform super admin, support admin and legacy platform admin | Exempt from commercial account billing; existing platform permissions still apply | Platform role and explicit agency permissions for agency data | No commercial paywall on the platform area; agency writes still require an allowed agency context and subscription unless a specific exemption exists |
| Tenant | Exempt | Personal account and tenancy records | Lease documents, receipts and essential tenancy flows remain available |
| Buyer, property seeker and customer | Exempt from platform subscription | Personal account; viewing charges remain separate | Existing viewing purchases and customer commitments remain governed by their own records |
| Independent landlord | Not currently supported as a subscription-paying account | No standalone subscription entity exists | Must use the existing agency relationship or await account-model work |
| Independent agent | Not currently supported as a standalone commercial account | Agency membership is the supported model | Agency staff inherit the agency subscription |

The backend checks role permission and subscription independently. An active subscription never grants a role permission. Employees do not receive personal billing requests from the trial reminder system.
