export type Product = { id?: string; sku: string; name: string; category: string; purity: string; weight: string; price: number; stock: number; image: string; metal: string; stone: string }
export const initialProducts: Product[] = [
  { sku: 'JWL-1001', name: 'Heritage ruby necklace', category: 'Necklaces', purity: '22K', weight: '25.50 g', price: 185000, stock: 5, metal: 'Yellow gold', stone: 'Ruby · 1.70 ct', image: 'photo-1599643478518-a784e5dc4c8f' },
  { sku: 'JWL-1002', name: 'Solitaire diamond ring', category: 'Rings', purity: '18K', weight: '6.20 g', price: 98000, stock: 8, metal: 'White gold', stone: 'Diamond · 0.50 ct', image: 'photo-1605100804763-247f67b3557e' },
  { sku: 'JWL-1003', name: 'Maharani jhumka earrings', category: 'Earrings', purity: '22K', weight: '12.80 g', price: 72000, stock: 3, metal: 'Yellow gold', stone: 'Uncut diamonds', image: 'photo-1535632066927-ab7c9ab60908' },
  { sku: 'JWL-1004', name: 'Celeste diamond pendant', category: 'Pendants', purity: '18K', weight: '4.80 g', price: 46500, stock: 2, metal: 'Rose gold', stone: 'Diamond · 0.32 ct', image: 'photo-1611652022419-a9419f74343d' },
  { sku: 'JWL-1005', name: 'Temple gold bangles', category: 'Bangles', purity: '22K', weight: '18.40 g', price: 128000, stock: 12, metal: 'Yellow gold', stone: 'Polki', image: 'photo-1617038220319-276d3cfab638' },
  { sku: 'JWL-1006', name: 'Pearl drop earrings', category: 'Earrings', purity: '18K', weight: '5.10 g', price: 38500, stock: 0, metal: 'Yellow gold', stone: 'Freshwater pearl', image: 'photo-1611652022419-a9419f74343d' },
]
export const money = (n: number) => '₹' + n.toLocaleString('en-IN')
export const nav = [ ['Overview','⌂'], ['Products','◇'], ['Inventory','▦'], ['Sales','↗'], ['Customers','♧'], ['Purchases','⇣'], ['Reports','▤'], ['Settings','⚙'] ]
export const transactions = [ ['Sale #S20251203','Ananya Mehta','₹1,85,000','10:42 am','S'], ['Purchase #P20251202','Maya Gold House','₹5,20,000','Yesterday','P'], ['Sale #S20251201','Riya Sharma','₹75,000','Yesterday','S'], ['Sale #S20251130','Ishaan Patel','₹2,10,000','Dec 1','S'] ]
