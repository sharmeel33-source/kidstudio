import {
  LayoutDashboard,
  Layers,
  Image,
  Shirt,
  FileText,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
}

export const navItems: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard },
  { label: 'Fabrics',   path: '/fabrics', icon: Layers },
  { label: 'Logos',     path: '/logos', icon: Image },
  { label: 'Designs',   path: '/designs', icon: Shirt },
  { label: 'Tech Pack', path: '/techpack', icon: FileText },
]
