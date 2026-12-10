import {
  LayoutDashboard,
  Layers,
  Image,
  Shirt,
  FileText,
  Ruler,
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
  { label: 'Sizes',     path: '/sizes', icon: Ruler },
  { label: 'Tech Pack', path: '/techpack', icon: FileText },
]
