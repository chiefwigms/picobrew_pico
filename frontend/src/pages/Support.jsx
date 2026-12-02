import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BookOpen, ChevronRight, Download, ExternalLink, Loader2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import Card, { CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import Badge from '../components/common/Badge'

const API = ''

async function fetchJSON(url, options = {}) {
  const res = await fetch(`${API}${url}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

const supportCategories = [
  {
    id: 'pico',
    name: 'PicoBrew Devices',
    items: [
      { name: 'Pico C', path: '/support/pico_c' },
      { name: 'Pico Pro', path: '/support/pico_pro' },
      { name: 'Pico S', path: '/support/pico_s' },
    ]
  },
  {
    id: 'ferm',
    name: 'Fermentation',
    items: [
      { name: 'PicoFerm', path: '/support/picoferm' },
      { name: 'iSpindel', path: '/support/iSpindel' },
      { name: 'Tilt', path: '/support/tilt' },
    ]
  },
  {
    id: 'still',
    name: 'Distillation',
    items: [
      { name: 'PicoStill', path: '/support/picostill' },
    ]
  },
  {
    id: 'zseries',
    name: 'Z Series',
    items: [
      { name: 'Z Series', path: '/support/z_series' },
      { name: 'Zymatic', path: '/support/zymatic' },
    ]
  },
  {
    id: 'resources',
    name: 'Resources',
    items: [
      { name: 'Additional Info', path: '/support/additional_info' },
      { name: 'Accessories', path: '/support/accessories' },
    ]
  },
]

export default function Support() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedPath = searchParams.get('page')

  const { data: pageData, isLoading } = useQuery({
    queryKey: ['support', selectedPath],
    queryFn: () => {
      if (!selectedPath) return null
      return fetchJSON(selectedPath === '/support' ? '/api/support' : `/api/support/content?path=${selectedPath}`)
    },
    enabled: true,
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Support & Documentation</h1>
        <p className="text-zinc-500 text-sm mt-1">Manuals, FAQs, and troubleshooting guides</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Support Categories */}
        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <h2 className="font-semibold">Device Support</h2>
            </CardHeader>
            <CardBody className="p-0">
              <div className="divide-y divide-border">
                {supportCategories.map((category) => (
                  <div key={category.id}>
                    <div className="px-4 py-2 text-xs text-zinc-500 uppercase tracking-wider bg-surface-alt">
                      {category.name}
                    </div>
                    {category.items.map((item) => (
                      <button
                        key={item.path}
                        onClick={() => setSearchParams({ page: item.path })}
                        className={`
                          w-full flex items-center justify-between px-4 py-3 text-sm text-left transition-colors
                          ${selectedPath === item.path
                            ? 'bg-primary/10 text-primary'
                            : 'text-zinc-400 hover:text-white hover:bg-surface-alt'
                          }
                        `}
                      >
                        <span>{item.name}</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>
        </div>

        {/* Content Area */}
        <div className="lg:col-span-2">
          {!selectedPath ? (
            <Card>
              <CardBody className="text-center py-12">
                <BookOpen className="w-12 h-12 mx-auto text-zinc-500 mb-4" />
                <h3 className="text-lg font-medium mb-2">Select a support topic</h3>
                <p className="text-zinc-500 text-sm">
                  Choose a device or topic from the list to view documentation
                </p>
              </CardBody>
            </Card>
          ) : isLoading ? (
            <Card>
              <CardBody className="flex items-center justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
              </CardBody>
            </Card>
          ) : (
            <SupportContent path={selectedPath} />
          )}
        </div>
      </div>
    </div>
  )
}

function SupportContent({ path }) {
  const pageInfo = supportCategories.flatMap(c => c.items).find(i => i.path === path)
  const pageName = pageInfo?.name || 'Documentation'

  const docs = getDocsForPage(path)

  if (docs.length === 0) {
    return (
      <Card>
        <CardBody className="text-center py-12">
          <p className="text-zinc-500">No documentation available for this page</p>
        </CardBody>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">{pageName}</h2>
      </div>

      {docs.map((doc, idx) => (
        <Card key={idx}>
          <CardHeader className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">{doc.title}</h3>
              {doc.owner && (
                <Badge variant="secondary" className="text-xs">{doc.owner}</Badge>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => window.open(doc.url, '_blank')}>
                <ExternalLink className="w-4 h-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => {
                const a = document.createElement('a')
                a.href = doc.url
                a.download = doc.url.split('/').pop() || 'download'
                a.click()
              }}>
                <Download className="w-4 h-4" />
                Download
              </Button>
            </div>
          </CardHeader>
          <CardBody>
            {doc.type === 'pdf' ? (
              <iframe
                src={`${doc.url}#toolbar=0`}
                className="w-full h-[600px] border-0 rounded"
                title={doc.title}
              />
            ) : doc.type === 'markdown' ? (
              <div className="prose prose-invert prose-sm max-w-none">
                <MarkdownContent url={doc.url} />
              </div>
            ) : (
              <div className="text-sm text-zinc-500">
                Unsupported document type: {doc.type}
              </div>
            )}
          </CardBody>
        </Card>
      ))}
    </div>
  )
}

function MarkdownContent({ url }) {
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useState(() => {
    fetch(url)
      .then(res => res.text())
      .then(text => {
        setContent(text)
        setLoading(false)
      })
      .catch(e => {
        setError(e.message)
        setLoading(false)
      })
  }, [url])

  if (loading) return <Loader2 className="w-6 h-6 animate-spin" />
  if (error) return <p className="text-red-500">Failed to load: {error}</p>

  return (
    <div
      className="text-sm"
      dangerouslySetInnerHTML={{ __html: simpleMarkdown(content) }}
    />
  )
}

function simpleMarkdown(text) {
  return text
    .replace(/^### (.+)$/gm, '<h3 class="text-lg font-semibold mt-4 mb-2">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="text-xl font-semibold mt-6 mb-3">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="text-2xl font-bold mt-6 mb-4">$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code class="bg-surface-alt px-1 rounded text-xs">$1</code>')
    .replace(/\n/g, '<br/>')
}

function getDocsForPage(path) {
  const docMap = {
    '/support/pico_c': [
      { title: 'Manual', url: '/static/support/pico-c/PicoC_Manual.pdf', type: 'pdf' },
      { title: 'FAQ', url: '/static/support/pico-c/Frequently-Asked-Questions.md', type: 'markdown', owner: 'Picobrew' },
      { title: 'Instructional Videos', url: '/static/support/pico-c/Instructional-Videos.md', type: 'markdown', owner: 'Picobrew' },
      { title: 'Base Recipes', url: '/static/support/legacy/pico-s/Base-Recipes.md', type: 'markdown', owner: 'Community' },
      { title: 'Troubleshooting', url: '/static/support/pico-c/PicoC_Troubleshooting.pdf', type: 'pdf' },
    ],
    '/support/pico_pro': [
      { title: 'Manual', url: '/static/support/pico-pro/PicoPro_Manual.pdf', type: 'pdf' },
      { title: 'FAQ', url: '/static/support/pico-pro/Frequently-Asked-Questions.md', type: 'markdown', owner: 'Picobrew' },
      { title: 'Base Recipes', url: '/static/support/legacy/pico-s/Base-Recipes.md', type: 'markdown', owner: 'Community' },
    ],
    '/support/pico_s': [
      { title: 'Manual', url: '/static/support/legacy/pico-s/Pico_Manual.pdf', type: 'pdf' },
      { title: 'FAQ', url: '/static/support/legacy/pico-s/Frequently-Asked-Questions.md', type: 'markdown', owner: 'Picobrew' },
      { title: 'Troubleshooting', url: '/static/support/legacy/pico-s/Pico_Troubleshooting.pdf', type: 'pdf' },
    ],
    '/support/picoferm': [
      { title: 'Manual', url: '/static/support/picoferm/PicoFerm_Manual.pdf', type: 'pdf' },
      { title: 'Troubleshooting', url: '/static/support/picoferm/PicoFerm_Troubleshooting.pdf', type: 'pdf' },
    ],
    '/support/iSpindel': [
      { title: 'FAQ', url: '/static/support/iSpindel/iSpindel.md', type: 'markdown', owner: 'Community' },
      { title: 'Instructional Videos', url: '/static/support/iSpindel/Instructional-Videos.md', type: 'markdown', owner: 'Community' },
    ],
    '/support/tilt': [
      { title: 'FAQ', url: '/static/support/tilt/tilt.md', type: 'markdown', owner: 'Community' },
      { title: 'Instructional Videos', url: '/static/support/tilt/Instructional-Videos.md', type: 'markdown', owner: 'Baron Brew Equipment' },
    ],
    '/support/picostill': [
      { title: 'Manual', url: '/static/support/picostill/PicoStill_Manual.pdf', type: 'pdf' },
      { title: 'Instructional Videos', url: '/static/support/picostill/Instructional-Videos.md', type: 'markdown', owner: 'Picobrew' },
      { title: 'Troubleshooting', url: '/static/support/picostill/PicoStill_Troubleshooting.pdf', type: 'pdf' },
    ],
    '/support/z_series': [
      { title: 'Assembly Guide', url: '/static/support/z-series/ZN_AssemblyGuide.pdf', type: 'pdf' },
      { title: 'FAQ', url: '/static/support/z-series/Frequently-Asked-Questions.md', type: 'markdown', owner: 'Picobrew' },
      { title: 'Base Recipes', url: '/static/support/z-series/Base-Recipes.md', type: 'markdown', owner: 'Community' },
      { title: 'Quick Start', url: '/static/support/z-series/Z_QuickStart.pdf', type: 'pdf' },
    ],
    '/support/zymatic': [
      { title: 'Manual', url: '/static/support/legacy/zymatic/Zymatic_Manual.pdf', type: 'pdf' },
      { title: 'FAQ', url: '/static/support/legacy/zymatic/Frequently-Asked-Questions.md', type: 'markdown', owner: 'Picobrew' },
      { title: 'Base Recipes', url: '/static/support/legacy/zymatic/Base-Recipes.md', type: 'markdown', owner: 'Community' },
      { title: 'Troubleshooting', url: '/static/support/legacy/zymatic/Zymatic_Troubleshooting.pdf', type: 'pdf' },
    ],
    '/support/accessories': [
      { title: 'Mini Kegerator Manual', url: '/static/support/accessories/MiniKegerator_Manual.pdf', type: 'pdf' },
    ],
  }
  return docMap[path] || []
}