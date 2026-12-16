import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState } from '../components/ui'

export default function NotFound() {
  return (
    <EmptyState icon={Compass} title="Page not found">
      <Link to="/command-center" className="text-indigo-600 hover:underline">Back to the Command Center</Link>
    </EmptyState>
  )
}
