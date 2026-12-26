/**
 * The tech pack as a PDF (@react-pdf/renderer, MIT). It only draws what
 * buildTechPack() produced: values that are null print as TO BE CONFIRMED.
 *
 * Page plan (fixed order; every page is landscape):
 *   1. LANDSCAPE: the design, status, specification, technical drawing, fabric
 *   2. LANDSCAPE: measurements (every size) and logo placement (every size)
 *   3. LANDSCAPE: bill of materials, colourways, production notes, checklist
 * If a page has more than fits, it continues on extra pages of the SAME orientation
 * straight after it, so the first three pages never change order.
 *
 * PDF colours live here as one palette because a PDF has no CSS variables.
 */
import { Circle, Document, G, Image, Line, Page, Path, Rect, StyleSheet, Svg, Text, View } from '@react-pdf/renderer'
import { TBC, type Maybe, type TechPackData } from './build'
import { callouts, logoMarks, shapes, VIEW } from './drawing'

const C = {
  text: '#2B2A28', muted: '#7A746B', line: '#ECE4D8', head: '#F4EEE5', accent: '#C8743C',
  soft: '#F3E7D9', danger: '#B4533C', white: '#FFFFFF',
}

const s = StyleSheet.create({
  page: { padding: 28, paddingBottom: 40, fontFamily: 'Helvetica', fontSize: 8.5, color: C.text, lineHeight: 1.35 },
  eyebrow: { fontSize: 7.5, letterSpacing: 1, color: C.muted },
  h1: { fontFamily: 'Times-Bold', fontSize: 22, lineHeight: 1.15, marginTop: 2 },
  h2: { fontFamily: 'Times-Bold', fontSize: 13, marginTop: 8, marginBottom: 3 },
  muted: { color: C.muted },
  banner: { backgroundColor: C.soft, borderLeft: `3 solid ${C.accent}`, padding: 6, marginTop: 6, marginBottom: 6 },
  row: { flexDirection: 'row', borderBottom: `0.5 solid ${C.line}`, alignItems: 'center' },
  head: { flexDirection: 'row', backgroundColor: C.head, borderBottom: `0.5 solid ${C.line}` },
  label: { width: 96, padding: 3, color: C.muted },
  value: { flex: 1, padding: 3 },
  cell: { padding: 1.3, flex: 1, textAlign: 'center' },
  first: { padding: 1.3, width: 150 },
  how: { padding: 1.3, width: 185, color: C.muted, fontSize: 7 },
  ref: { padding: 1.3, width: 22, color: C.accent, fontFamily: 'Helvetica-Bold' },
  tbc: { color: C.danger, fontFamily: 'Helvetica-Bold' },
  footer: { position: 'absolute', bottom: 16, left: 28, right: 28, textAlign: 'center', color: C.muted, fontSize: 7 },
  cols: { flexDirection: 'row', gap: 16, marginTop: 4 },
  swatch: { width: 11, height: 11, marginRight: 6, border: `0.5 solid ${C.line}` },
  bold: { fontFamily: 'Helvetica-Bold' },
})

export interface TechPackImages {
  thumbnail: string | null
  fabric: string | null
  /** colourway fabric pictures by fabric id */
  fabrics?: Record<string, string | null>
  logos: Record<string, string | null>
}

const Value = ({ value, short = false }: { value: Maybe; short?: boolean }) =>
  value ? <Text>{value}</Text> : <Text style={s.tbc}>{short ? 'TBC' : TBC}</Text>

function Table({ rows }: { rows: { label: string; value: Maybe }[] }) {
  return (
    <View>
      {rows.map(row => (
        <View key={row.label} style={s.row} wrap={false}>
          <Text style={s.label}>{row.label}</Text>
          <View style={s.value}><Value value={row.value} /></View>
        </View>
      ))}
    </View>
  )
}

/** Long text is shortened on the page so the fixed layout holds (the full text stays in the app). */
export function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`
}

/** (page numbers via `render` do not print in this setup, so each page names its section instead) */
function Footer({ data, section }: { data: TechPackData; section: string }) {
  return (
    <>
      <Text fixed style={s.footer}>
        {[data.brand, clip(data.designName, 60)].filter(Boolean).join(' · ')} · {data.generatedOn} · {section}     Made with KIDSTUDIO AI
      </Text>
    </>
  )
}

function FlatDrawing({ data, width }: { data: TechPackData; width: number }) {
  const input = data.drawing
  const box = { w: VIEW.width + 28, h: VIEW.height + 12 }
  return (
    <Svg viewBox={`-14 -4 ${box.w} ${box.h}`} style={{ width, height: (width * box.h) / box.w }}>
      {shapes(input).map((shape, i) => shape.kind === 'path'
        ? <Path key={i} d={shape.d!} stroke={C.text} strokeWidth={1.2} fill={C.white} />
        : <Line key={i} x1={shape.from![0]} y1={shape.from![1]} x2={shape.to![0]} y2={shape.to![1]} stroke={C.muted} strokeWidth={0.8} strokeDasharray={shape.dashed ? '3 3' : undefined} />)}
      {logoMarks(input).marks.map(mark => (
        <G key={mark.tag}>
          <Rect x={mark.x} y={mark.y} width={mark.w} height={mark.h} rx={2} fill={C.white} stroke={C.text} strokeWidth={1} strokeDasharray="3 2" />
          <Text x={mark.x + 5.5} y={mark.y + 11} style={{ fontSize: 8, fill: C.text }}>{mark.tag}</Text>
        </G>
      ))}
      {callouts(input).map(c => (
        <G key={c.pointId}>
          <Line x1={c.from[0]} y1={c.from[1]} x2={c.to[0]} y2={c.to[1]} stroke={C.accent} strokeWidth={1.4} />
          <Circle cx={c.badge[0]} cy={c.badge[1]} r={7} fill={C.accent} />
          <Text x={c.badge[0] - 2.6} y={c.badge[1] + 3} style={{ fontSize: 8, fill: C.white }}>{c.ref}</Text>
        </G>
      ))}
    </Svg>
  )
}

export default function TechPackDocument({ data, images }: { data: TechPackData; images: TechPackImages }) {
  const open = data.open.length
  const m = data.measurements
  return (
    <Document title={`${data.designName} — tech pack`} author={data.brand ?? 'KIDSTUDIO AI'} subject="Tech pack">
      {/* ── Page 1: landscape ─────────────────────────────────────────────── */}
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View style={{ flex: 1, paddingRight: 14 }}>
            <Text style={s.eyebrow}>{(data.brand ?? 'KIDSTUDIO AI').toUpperCase()} · TECH PACK</Text>
            <Text style={s.h1}>{clip(data.designName, 70)}</Text>
            <Text style={[s.muted, { marginTop: 2 }]}>{data.garment} · {data.generatedOn}</Text>
          </View>
          <View style={[s.banner, { width: 300, marginTop: 0, marginBottom: 0 }]}>
            <Text style={s.bold}>{open ? `NOT READY FOR PRODUCTION: ${open} item(s) to be confirmed` : 'All details in this document are filled in'}</Text>
            <Text style={s.muted}>TO BE CONFIRMED (TBC) = not approved yet. Checklist: page 3.</Text>
          </View>
        </View>

        <View style={s.cols}>
          <View style={{ width: 240 }}>
            {images.thumbnail && (
              <View style={{ marginBottom: 6 }}>
                <Image src={images.thumbnail} style={{ width: 240, height: 130, objectFit: 'contain', border: `0.5 solid ${C.line}` }} />
                <Text style={[s.muted, { fontSize: 7, marginTop: 1 }]}>Computer preview — not to scale</Text>
              </View>
            )}
            <Text style={[s.h2, { marginTop: 0 }]}>Specification</Text>
            <Table rows={data.spec} />
          </View>

          <View style={{ width: 320, alignItems: 'center' }}>
            <Text style={[s.h2, { marginTop: 0, alignSelf: 'flex-start' }]}>Technical drawing</Text>
            <FlatDrawing data={data} width={285} />
            <Text style={[s.muted, { fontSize: 7, textAlign: 'center' }]}>Front flat, schematic, NOT TO SCALE. Letters match the “Ref” column on page 2. Buttons are not drawn: their number is to be confirmed.</Text>
            <View style={{ alignSelf: 'stretch', marginTop: 4, flexDirection: 'row', flexWrap: 'wrap' }}>
              {data.logos.map(logo => (
                <Text key={logo.tag} style={{ fontSize: 7, width: '100%' }}><Text style={s.ref}>{logo.tag}  </Text>{clip(logo.logoName, 24)}, {logo.position}{logoMarks(data.drawing).notShown.some(n => n.tag === logo.tag) ? ' (on the back, not drawn)' : ''}: size and position per size on page 2</Text>
              ))}
              {m.state === 'approved'
                ? m.rows.filter(r => r.ref).map(r => (
                  <Text key={r.pointId} style={{ fontSize: 7, width: '50%', paddingRight: 4 }}><Text style={s.ref}>{r.ref}  </Text>{r.label}</Text>
                ))
                : <Text style={[s.tbc, { fontSize: 7.5 }]}>Measurement points: {TBC} (no approved size chart linked)</Text>}
            </View>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={[s.h2, { marginTop: 0 }]}>Fabric</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 4 }}>
              {images.fabric && <Image src={images.fabric} style={{ width: 56, height: 56, objectFit: 'cover' }} />}
              <Text style={[s.bold, { flex: 1 }]}>{data.fabric.name}{data.fabric.plain ? ' (plain)' : ''}</Text>
            </View>
            <Table rows={data.fabric.rows} />
          </View>
        </View>
        <Footer data={data} section="1 · Overview" />
      </Page>

      {/* ── Page 2: landscape ─────────────────────────────────────────────── */}
      <Page size="A4" orientation="landscape" style={s.page}>
        <Text style={[s.h2, { marginTop: 0 }]}>Measurements</Text>
        {m.state === 'none' ? (
          <View style={s.banner}>
            <Text style={[s.tbc, { marginBottom: 2 }]}>{TBC}</Text>
            <Text>{m.reason} No measurements are printed until an approved size chart is linked to this design.</Text>
          </View>
        ) : (
          <>
            <Text style={s.muted}>
              Size chart “{m.chartLabel}”, approved {m.approvedOn ?? '(date not recorded)'}. Values in {m.unit === 'cm' ? 'cm (to 0.1)' : 'inches (to the nearest 1/8)'}.
              “c” = calculated from a base size and grading steps. TBC = to be confirmed.
            </Text>
            <View style={[s.head, { marginTop: 4 }]}>
              <Text style={[s.ref, s.bold]}>Ref</Text>
              <Text style={[s.first, s.bold]}>Measurement</Text>
              <Text style={[s.how, s.bold]}>How to measure</Text>
              {m.sizes.map(size => <Text key={size} style={[s.cell, s.bold]}>{size}</Text>)}
            </View>
            {m.rows.map(row => (
              <View key={row.pointId} style={s.row} wrap={false}>
                <Text style={s.ref}>{row.ref ?? ''}</Text>
                <Text style={s.first}>{row.label}</Text>
                <View style={s.how}>{row.how ? <Text>{clip(row.how, 50)}</Text> : <Text style={s.tbc}>TBC</Text>}</View>
                {row.cells.map((cell, i) => (
                  <View key={i} style={s.cell}>
                    {cell ? <Text>{cell.text}{cell.source === 'calculated' ? ' c' : ''}</Text> : <Text style={s.tbc}>TBC</Text>}
                  </View>
                ))}
              </View>
            ))}
            {m.missing > 0 && <Text style={[s.tbc, { marginTop: 4 }]}>{m.missing} value(s) are TO BE CONFIRMED. Do not produce those sizes until they are filled in and approved.</Text>}
          </>
        )}

        <Text style={s.h2}>Logo placement</Text>
        {data.logos.length === 0 && <Text>This design has no logo.</Text>}
        {data.logos.map((logo, index) => (
          <View key={index} style={{ marginBottom: 5 }} wrap={false}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              {images.logos[logo.logoId] && <Image src={images.logos[logo.logoId]!} style={{ width: 26, height: 26, objectFit: 'contain' }} />}
              <View style={{ flex: 1 }}>
                <Text style={s.bold}>{logo.tag}  {logo.logoName} — {logo.position}</Text>
                <Text>Method: {logo.method ?? <Text style={s.tbc}>{TBC}</Text>}
                  {logo.colourCount ? ` · up to ${logo.colourCount} colours (preview setting)` : ''}
                  {logo.patch ? ` · ${logo.patch}` : ''}
                  {logo.referenceText ? ` · ${logo.referenceText}` : ''}</Text>
              </View>
            </View>
            {logo.note && <Text style={[s.tbc, { marginVertical: 2 }]}>{logo.note}</Text>}
            {logo.sizes.length > 0 && (
              <View style={{ marginTop: 2 }}>
                <View style={s.head}>
                  <Text style={[s.first, s.bold, { width: 120 }]}>Size ({data.unit})</Text>
                  {logo.sizes.map(size => <Text key={size.size} style={[s.cell, s.bold]}>{size.size}</Text>)}
                </View>
                {([['Width', 'width'], ['Height', 'height'], ['Down', 'down'], ['Across', 'across']] as const).map(([name, key]) => (
                  <View key={key} style={s.row} wrap={false}>
                    <Text style={[s.first, { width: 120 }]}>{name}</Text>
                    {logo.sizes.map(size => <View key={size.size} style={s.cell}><Value value={size[key]} short /></View>)}
                  </View>
                ))}
              </View>
            )}
          </View>
        ))}
        <Text style={[s.muted, { marginTop: 2 }]}>
          Logo sizes and positions are the approved placement standards for each size. Positions seen in the computer preview are not used.
        </Text>
        <Footer data={data} section="2 · Measurements and logos" />
      </Page>

      {/* ── Page 3: landscape ─────────────────────────────────────────────── */}
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ width: '49%' }}>
            <Text style={[s.h2, { marginTop: 0 }]}>Bill of materials</Text>
            <View style={s.head}><Text style={[s.first, s.bold, { width: 90 }]}>Item</Text><Text style={[s.value, s.bold]}>Detail</Text><View style={[s.cell, { flexGrow: 0, flexShrink: 0, flexBasis: 74, width: 74 }]}><Text style={s.bold}>Quantity</Text></View></View>
            {data.bom.map(line => (
              <View key={line.item + line.detail} style={s.row} wrap={false}>
                <Text style={[s.first, { width: 90 }]}>{line.item}</Text>
                <Text style={s.value}>{line.detail}</Text>
                <View style={[s.cell, { flexGrow: 0, flexShrink: 0, flexBasis: 74, width: 74 }]}><Value value={line.quantity} short /></View>
              </View>
            ))}
          </View>
          <View style={{ width: '49%' }}>
            <Text style={[s.h2, { marginTop: 0 }]}>Production notes</Text>
            {data.notes.map(note => <Text key={note} style={{ marginBottom: 3 }}>• {note}</Text>)}
          </View>
        </View>

        <Text style={s.h2}>Colourways</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {data.colourways.map(way => (
          <View key={way.name} wrap={false} style={{ width: '32%', marginBottom: 3, borderBottom: `0.5 solid ${C.line}`, paddingBottom: 3 }}>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginBottom: 2 }}>
              {images.fabrics?.[way.fabricId ?? ''] && <Image src={images.fabrics[way.fabricId!]!} style={{ width: 26, height: 26, objectFit: 'cover' }} />}
              <Text style={[s.bold, { flex: 1 }]}>{way.name} · {clip(way.fabric, 28)}</Text>
            </View>
            {way.swatches.map(sw => (
              <View key={sw.label} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 0.8 }}>
                <View style={[s.swatch, sw.hex ? { backgroundColor: sw.hex } : {}]} />
                <Text style={{ width: 84, fontSize: 7.5 }}>{sw.label}</Text>
                {sw.hex ? <Text style={{ fontSize: 7 }}>{sw.hex.toUpperCase()} (screen; code TBC)</Text> : <Text style={[s.tbc, { fontSize: 7 }]}>{TBC}</Text>}
              </View>
            ))}
          </View>
        ))}
        </View>

        <Text style={s.h2}>To be confirmed before production</Text>
        {data.open.length === 0 ? <Text>Nothing outstanding.</Text> : (
          <View style={{ flexDirection: 'row', gap: 16 }}>
            {[data.open.slice(0, Math.ceil(data.open.length / 2)), data.open.slice(Math.ceil(data.open.length / 2))].map((half, n) => (
              <View key={n} style={{ flex: 1 }}>
                {half.map(item => <Text key={item} style={{ marginBottom: 2 }}>[ ]  {item}</Text>)}
              </View>
            ))}
          </View>
        )}
        <Footer data={data} section="3 · Materials, colourways and notes" />
      </Page>
    </Document>
  )
}
