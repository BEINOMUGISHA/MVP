import { rolePermissions } from '@webinfo-net/business-logic';
const roles = ['agent', 'property-manager', 'agency-manager', 'agency-admin', 'agency-owner'];
for (const role of roles) {
  console.log(role + ': ' + rolePermissions(role).join(', '));
}
