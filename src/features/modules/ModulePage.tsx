import { useQuery } from '@tanstack/react-query'
import { Icon } from '../../components/ui/Icon'
import { money, type Product } from '../catalogue/data'
import { img } from '../catalogue/image'
import { getCustomers, getDashboard, getInventory, getPurchases, getSales, getSuppliers } from '../../services/api'
import { queryKeys } from '../../services/queryKeys'

type ModulePageProps = { page: string; products: Product[]; setModal: (modal: string) => void; notify: (message: string) => void; setPage: (page: string) => void }
type ModuleRecord = { id: string; name?: string; email?: string; phone?: string; invoiceNo?: string; orderNo?: string; totalCents?: number; status?: string; createdAt?: string }

export function ModulePage({ page, products, setModal, notify, setPage }: ModulePageProps) {
  const enabled = (name: string) => page === name
  const customers = useQuery({ queryKey: queryKeys.customers, queryFn: ({ signal }) => getCustomers(signal), enabled: enabled('Customers') })
  const suppliers = useQuery({ queryKey: queryKeys.suppliers, queryFn: ({ signal }) => getSuppliers(signal), enabled: enabled('Purchases') })
  const inventory = useQuery({ queryKey: queryKeys.inventory, queryFn: ({ signal }) => getInventory(signal), enabled: enabled('Inventory') })
  const sales = useQuery({ queryKey: queryKeys.sales, queryFn: ({ signal }) => getSales(signal), enabled: enabled('Sales') || enabled('Reports') })
  const purchases = useQuery({ queryKey: queryKeys.purchases, queryFn: ({ signal }) => getPurchases(signal), enabled: enabled('Purchases') })
  const dashboard = useQuery({ queryKey: queryKeys.dashboard, queryFn: ({ signal }) => getDashboard(signal), enabled: enabled('Overview') || enabled('Reports') })
  const totalStock = inventory.data?.data.reduce((sum, row) => sum + row.availableQty, 0) ?? products.reduce((sum, product) => sum + product.stock, 0)
  const selectedData = (page === 'Customers' ? customers.data?.data : page === 'Purchases' ? purchases.data?.data : page === 'Sales' || page === 'Reports' ? sales.data?.data : undefined) as ModuleRecord[] | undefined
  const isLoading = page === 'Customers' ? customers.isPending : page === 'Purchases' ? purchases.isPending || suppliers.isPending : page === 'Sales' ? sales.isPending : page === 'Reports' ? sales.isPending || dashboard.isPending : page === 'Inventory' ? inventory.isPending : false
  const error = page === 'Customers' ? customers.error : page === 'Purchases' ? purchases.error || suppliers.error : page === 'Sales' || page === 'Reports' ? sales.error || dashboard.error : page === 'Inventory' ? inventory.error : null
  const title = page === 'Inventory' ? 'Every piece in its place.' : page === 'Sales' ? 'Good things are selling.' : page === 'Customers' ? 'The people behind the purchases.' : page === 'Purchases' ? 'Thoughtful sourcing starts here.' : page === 'Reports' ? 'A clearer view of your business.' : 'The details behind your store.'
  const buttonLabel = page === 'Inventory' ? 'Record movement' : page === 'Sales' ? 'New sale' : page === 'Products' ? 'Add product' : 'Add new'
  const openAction = () => page === 'Inventory' ? setModal('Stock movement') : page === 'Sales' ? setModal('New sale') : page === 'Products' ? setModal('New product') : notify('This action is not available yet.')

  return <section className="module-page">
    <div className="module-welcome"><span className="module-art">✳</span><div><span className="eyebrow gold">{page.toUpperCase()} · YOUR STORE</span><h2>{title}</h2><p>Business records load from your secure workspace.</p></div></div>
    <div className="module-metrics">
      <div className="panel module-metric"><span>{page === 'Inventory' ? 'Pieces in stock' : page === 'Customers' ? 'Customers' : page === 'Purchases' ? 'Supplier orders' : page === 'Sales' ? 'Sales records' : 'This month’s revenue'}</span><b>{page === 'Inventory' ? totalStock : page === 'Customers' ? customers.data?.meta.total ?? '—' : page === 'Purchases' ? purchases.data?.meta.total ?? '—' : page === 'Sales' ? sales.data?.meta.total ?? '—' : dashboard.data ? money(Math.round(dashboard.data.monthRevenueCents / 100)) : '—'}</b><small>{page === 'Inventory' ? 'Across your accessible branches' : 'Current business records'}</small></div>
      <div className="panel module-metric"><span>Products in collection</span><b>{dashboard.data?.products ?? products.length}</b><small>Active jewellery designs</small></div>
      <div className="panel module-metric"><span>Needs a little attention</span><b>{dashboard.data?.lowStock ?? products.filter(product => product.stock < 4).length}</b><small>Pieces low in stock</small></div>
    </div>
    <div className="panel module-table"><div className="panel-heading"><div><h2>{page === 'Inventory' ? 'Stock at a glance' : page === 'Sales' ? 'Latest at the counter' : page === 'Customers' ? 'Your customers' : page === 'Purchases' ? 'Recent supplier activity' : page === 'Reports' ? 'Business activity' : 'Your jewellery collection'}</h2><p>Live records from your workspace.</p></div><button className="button primary" onClick={openAction}><Icon name="plus" size={15}/>{buttonLabel}</button></div>
      {page === 'Settings' ? <div className="settings-grid">{['Business profile','Metal rates & tax','Team & permissions','Preferences'].map(item=><button key={item} onClick={()=>notify(`${item} settings are not configured yet`)}><span>⚙</span><b>{item}</b><small>Manage your workspace</small><i>↗</i></button>)}</div>
        : isLoading ? <div className="empty-state"><h3>Loading records…</h3></div>
        : error ? <div className="empty-state"><h3>Could not load this section</h3><p>{error instanceof Error ? error.message : 'Check your API connection and permissions.'}</p></div>
        : page === 'Customers' ? <div className="customer-list">{(selectedData ?? []).map(customer => <div className="customer-row" key={customer.id}><span className="customer-avatar">{customer.name?.slice(0,2).toUpperCase()}</span><span><b>{customer.name}</b><small>{customer.email ?? customer.phone ?? 'Customer'}</small></span><span className="customer-spend"><small>Account</small><b>{customer.phone ?? '—'}</b></span></div>)}{!selectedData?.length && <div className="empty-state"><h3>No customers yet</h3><p>Customer records will appear here when added to your workspace.</p></div>}</div>
        : page === 'Purchases' ? <div className="customer-list">{(suppliers.data?.data ?? []).map(supplier=><div className="customer-row" key={supplier.id}><span className="customer-avatar">{supplier.name.slice(0,2).toUpperCase()}</span><span><b>{supplier.name}</b><small>{supplier.email ?? supplier.phone ?? 'Supplier'}</small></span></div>)}{(selectedData ?? []).map(purchase=><div className="customer-row" key={purchase.id}><span className="customer-avatar">PO</span><span><b>{purchase.orderNo}</b><small>{purchase.status}</small></span><span className="customer-spend"><b>{money(Math.round((purchase.totalCents ?? 0) / 100))}</b></span></div>)}{(suppliers.data?.data?.length ?? 0) === 0 && (selectedData?.length ?? 0) === 0 && <div className="empty-state"><h3>No supplier activity yet</h3></div>}</div>
        : page === 'Sales' || page === 'Reports' ? <div className="customer-list">{(selectedData ?? []).map(sale=><div className="customer-row" key={sale.id}><span className="customer-avatar">₹</span><span><b>{sale.invoiceNo}</b><small>{sale.createdAt ? new Date(sale.createdAt).toLocaleString() : ''} · {sale.status}</small></span><span className="customer-spend"><b>{money(Math.round((sale.totalCents ?? 0) / 100))}</b></span></div>)}{!selectedData?.length && <div className="empty-state"><h3>No sales yet</h3><p>Completed sales appear here.</p></div>}</div>
        : <div className="module-products">{products.map(product=><button className="module-product" key={product.sku} onClick={()=>page==='Inventory'?setModal('Stock movement'):setPage('Products')}><img src={img(product.image)} alt="" loading="lazy"/><span><b>{product.name}</b><small>{product.sku} · {product.category} · {product.purity}</small></span><span className="module-stock"><b>{page==='Inventory'?`${product.stock} pieces`:money(product.price)}</b><small>{product.stock===0?'Out of stock':product.stock<4?'Running low':'In stock'}</small></span><span className="module-arrow">↗</span></button>)}</div>}
      <button className="panel-footer" onClick={()=>setPage(page==='Inventory'?'Products':page==='Sales'?'Reports':page)}>{page==='Inventory'?'Explore the full product collection':`Explore all ${page.toLowerCase()}`} <Icon name="arrow" size={14}/></button>
    </div>
  </section>
}
