import { ShoppingBasket, Pill, Shirt, Smartphone, Pencil, Store, ScanLine, Boxes, Receipt, QrCode, BarChart3, ShieldCheck, Users, MessageSquare, Lock, Zap, Package } from 'lucide-react'

export const navLinks = [
  { label: 'What you get', href: '#capabilities' },
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'FAQ', href: '#faq' },
]

export const heroStats = [
  { label: 'Rupees and GST', value: '₹ INR' },
  { label: 'Your own payment QR', value: 'UPI' },
  { label: 'For your customers', value: 'No login' },
]

export const trustBadges = ['Kirana', 'General stores', 'Pharmacies', 'Clothing', 'Stationery']

export const capabilities = [
  { title: 'Barcode billing', description: 'Type or scan a barcode with a handheld scanner, or search by name. Totals are checked on the server.', icon: ScanLine },
  { title: 'Inventory and alerts', description: 'Stock updates with every sale. Low-stock and out-of-stock alerts reach you automatically.', icon: Boxes },
  { title: 'Customer QR ordering', description: 'Customers scan your QR, pick items and send an order. No app and no login.', icon: QrCode },
  { title: 'Your own payment QR', description: 'Upload the UPI QR from your payment app. You confirm each payment yourself.', icon: Smartphone },
  { title: 'Reports and GST summary', description: 'Daily sales, top products, payment methods and GST by rate, for any date range.', icon: BarChart3 },
  { title: 'Safe shop accounts', description: 'Every shop sees only its own data. Add managers and cashiers with limited access.', icon: ShieldCheck },
]

export const features = [
  { title: 'Fast billing screen', description: 'Edit quantity, discount and GST, then confirm in one tap. Print or save the invoice as PDF.', icon: Receipt },
  { title: 'Stock that never goes negative', description: 'Every change is logged with a reason, and double submits never deduct stock twice.', icon: Package },
  { title: 'Price negotiation', description: 'Customers can make an offer. You accept, counter or decline, and the invoice shows the final price.', icon: MessageSquare },
  { title: 'Customers and history', description: 'Mobile numbers on bills build your customer list with purchase history.', icon: Users },
  { title: 'Team roles', description: 'Owners, managers and cashiers each get the access they need, invited with a link.', icon: Store },
  { title: 'Made for India', description: 'Indian rupees, mobile number formats, GST rates and UPI payments throughout.', icon: Zap },
]

export const highlights = [
  { title: 'Safe by design', description: 'Database rules keep each shop\'s bills, stock and customers private.', icon: Lock },
  { title: 'Works on any phone', description: 'The billing screen and customer page are built for small screens.', icon: Smartphone },
]

export const steps = [
  { title: 'Set up your shop', description: 'Add products with prices, GST and barcodes, then upload your payment QR.', icon: Store },
  { title: 'Bill or let customers order', description: 'Scan items at the counter, or show the customer QR so people order from their own phone.', icon: ScanLine },
  { title: 'Track stock and sales', description: 'Approve orders, record payments and watch stock, reports and alerts update.', icon: BarChart3 },
]

export const demoCards = [
  { title: 'Orders inbox', description: 'Customer orders and price offers arrive live. Approve a payment and stock updates.' },
  { title: 'Inventory view', description: 'See what is in stock, low or out, with a full history of every change.' },
  { title: 'Reports', description: 'Sales, GST and top products for any date range, without a spreadsheet.' },
]

export const useCases = [
  { title: 'Kirana and grocery', description: 'Fast billing for loose and packaged items.', icon: ShoppingBasket },
  { title: 'General stores', description: 'Keep track of hundreds of everyday products.', icon: Store },
  { title: 'Medical and pharmacy', description: 'Know what is running low before it sells out.', icon: Pill },
  { title: 'Clothing and boutiques', description: 'Price, GST and stock for every item.', icon: Shirt },
  { title: 'Stationery and electronics', description: 'Barcodes and quick checkout for small items.', icon: Pencil },
]

export const faqs = [
  { question: 'Do my customers need to install an app or log in?', answer: 'No. They scan your QR code, search items, send an order and download a receipt from a normal web page.' },
  { question: 'How do UPI payments work?', answer: 'You upload your own payment QR. Customers pay you directly and tell the shop. You check your UPI app and approve the order. Automatic payment confirmation is not connected.' },
  { question: 'Can customers see my exact stock?', answer: 'No. They only see whether an item is available or not.' },
  { question: 'Can I give my staff access?', answer: 'Yes. Invite managers and cashiers with a link. Cashiers can bill but cannot change prices or settings.' },
  { question: 'Is my shop data private?', answer: 'Each shop can only access its own products, bills and customers, enforced in the database.' },
  { question: 'Can I print invoices?', answer: 'Yes. Open any invoice and choose Print or Save as PDF.' },
]
