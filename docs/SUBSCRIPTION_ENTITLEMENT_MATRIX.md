# Subscription entitlement matrix

| Capability or action | Active trial / paid | Expired / no subscription | Notes |
| --- | --- | --- | --- |
| Read subscription status and plan | Allowed to agency members | Allowed to agency members | Status is backend-derived; billing history is restricted to billing permission |
| Start the initial trial / choose a plan | Billing administrator | Billing administrator | No client flag can skip the configured trial; an existing subscription prevents another registration |
| Pay, renew, cancel or resume | Billing administrator | Billing administrator | Existing payment provider verification is reused |
| Create property | Role and plan limit required | Blocked | Server checked |
| Edit property / restore archived property | Role and active entitlement required | Blocked | Direct backend calls also reject |
| Publish property | Role, entitlement and active listing allowance required | Blocked | Withdrawing or archiving a listing remains available |
| Add team member / change commercial team access | Team permission and entitlement required | Blocked | Removing staff access remains available |
| Change agency profile, branding, commission settings or branches | Agency permission and entitlement required | Blocked | Platform review actions keep their platform permission rules |
| Add landlord/customer records or assign properties | Agency permission and entitlement required | Blocked | Reading and updating existing customer/landlord records remains available for continuity |
| Configure workflows | Automation permission and entitlement required | Blocked | Existing scheduled workflows and operational reminders are not disabled by this change |
| Create an agreement or offer | Role permission and entitlement required | Blocked for new commercial work | Existing signatures, negotiations and transaction commitments remain available |
| Manage agency commission rules/partners | Commission permission and entitlement required | Blocked | Existing settlement, approval and payment records remain available |
| Manage viewing packages and buy/redeem viewing passes | Viewing permission and viewing payment rules | Unchanged by agency subscription status | Customer viewing passes, paid entitlements and confirmed visits remain separate |
| Tenant, rent, maintenance and existing transaction duties | Existing role permission | Allowed where the operation fulfills an existing obligation | Urgent maintenance and essential tenancy/payment flows are preserved |
| View history and existing records | Existing read permission | Allowed | Records are not deleted or held hostage |
| Customer viewing purchase | Separate viewing payment entitlement | Unchanged | A viewing payment never activates an agency subscription |

The route gate improves the interface; the Convex mutation check is the security boundary. This matrix covers implemented checks, not every product operation. See the migration plan for enforcement work that remains.
