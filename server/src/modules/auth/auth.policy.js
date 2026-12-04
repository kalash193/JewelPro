const adminPermissions = [
  'products.read', 'products.create', 'products.update',
  'inventory.read', 'inventory.adjust',
  'sales.read', 'sales.create',
  'customers.read', 'customers.create',
  'suppliers.read', 'suppliers.create',
  'purchases.read', 'purchases.create',
  'reports.read', 'settings.manage', 'users.manage',
]

const rolePermissions = {
  admin: adminPermissions,
  manager: [
    'products.read', 'inventory.read', 'inventory.adjust',
    'sales.read', 'sales.create', 'customers.read',
    'suppliers.read', 'purchases.read', 'reports.read',
  ],
  staff: ['products.read', 'inventory.read', 'sales.read', 'sales.create', 'customers.read'],
}

export function isAdminRole(role) {
  return role === 'owner' || role === 'admin'
}

export function permissionsForRole(role, existingPermissions = []) {
  if (isAdminRole(role)) return [...new Set([...existingPermissions, ...adminPermissions])]
  if (role === 'manager' || role === 'staff') return rolePermissions[role]
  return existingPermissions
}

export function safeUser(user) {
  return {
    id: user._id.toString(),
    businessId: user.businessId,
    businessName: user.businessName,
    email: user.email,
    name: user.name,
    role: user.role,
    permissions: permissionsForRole(user.role, user.permissions),
    branchIds: user.branchIds,
  }
}
