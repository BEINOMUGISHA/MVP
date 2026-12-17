# Jurisdiction compatibility matrix

This matrix describes what the repository currently models; it does not certify compliance with local law.

| Dimension | Current evidence | Launch status |
| --- | --- | --- |
| Country | Profile and address schema contain country fields; product copy and phone utilities are Uganda-oriented | Uganda is the evidenced operating market; other countries require configuration and validation |
| Currency | Listings and financial records carry currencies; formatting helpers are shared | Per-record currency supported; verify every aggregate avoids mixing currencies |
| Time zone | Shared date utility uses Kampala time | Not yet jurisdiction-selectable |
| Address hierarchy | District/city/area and country fields appear in records/search | Vocabularies and formats are not proven configurable by jurisdiction |
| Payments | Provider adapters and availability are configured on backend | Availability/credentials must be explicitly configured per launch market |
| Licensing, taxes, legal documents, identity checks | No verified jurisdiction rules included in this audit | Must be reviewed and configured with qualified local guidance before expanding |

Do not advertise multi-country regulatory readiness based only on generic country/address fields. A new jurisdiction needs approved currency, time-zone, location vocabulary, payment availability and legal/document policy before activation.
