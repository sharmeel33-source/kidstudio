/**
 * The tech pack as a PDF (@react-pdf/renderer, MIT). It only draws what
 * buildTechPack() produced: values that are null print as TO BE CONFIRMED.
 * PDF colours live here as one palette because a PDF has no CSS variables.
 */
import { Circle, Document, G, Image, Line, Page, Path, StyleSheet, Svg, Text, View } from '@react-pdf/renderer'
import { TBC, type Maybe, type TechPackData } from './build'
import { callouts, shapes, VIEW } from './drawing'

const C = {
  text: '#2B2A28', muted: '#7A746B', line: '#ECE4D8', head: '#F4EEE5', accent: '#C8743C',
  soft: '#F3E7D9', danger: '#B4533C', white: '#FFFFFF',
}

const s = StyleSheet.create({
  page: { padding: 32, paddingBottom: 48, fontFamily: 'Helvetica', fontSize: 9, color: C.text, lineHeight: 1.4 },
  h1: { fontFamily: 'Times-Bold', fontSize: 24, marginBottom: 2 },
  h2: { fontFamily: 'Times-Bold', fontSize: 14, marginTop: 14, marginBottom: 6, color: C.text },
  muted: { color: C.muted },
  banner: { backgroundColor: C.soft, borderLeft: `3 solid ${C.accent}`, padding: 8, marginVertical: 8 },
  row: { flexDirection: 'row', borderBottom: `0.5 solid ${C.line}` },
  head: { flexDirection: 'row', backgroundColor: C.head, borderBottom: `0.5 solid ${C.line}` },
  label: { width: 130, padding: 4, color: C.muted },
  value: { flex: 1, padding: 4 },
  cell: { padding: 3, flex: 1, textAlign: 'center' },
  first: { padding: 3, width: 150 },
  how: { padding: 3, width: 110, color: C.muted },
  ref: { padding: 3, width: 22, color: C.accent, fontFamily: 'Helvetica-Bold' },
  tbc: { color: C.danger, fontFamily: 'Helvetica-Bold' },
  footer: { position: 'absolute', bottom: 20, left: 32, right: 32, flexDirection: 'row', justifyContent: 'space-between', color: C.muted, fontSize: 7 },
  twoCol: { flexDirection: 'row', gap: 14 },
  picture: { width: 170, height: 170, objectFit: 'contain', border: `0.5 solid ${C.line}` },
  swatch: { width: 12, height: 12, marginRight: 6, border: `0.5 solid ${C.line}` },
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

function FlatDrawing({ data }: { data: TechPackData }) {
  const input = data.drawing
  return (
    <Svg viewBox={`-14 -4 ${VIEW.width + 28} ${VIEW.height + 12}`} style={{ width: 360, height: 360 * (VIEW.height + 12) / (VIEW.width + 28) }}>
      {shapes(input).map((shape, i) => shape.kind === 'path'
        ? <Path key={i} d={shape.d!} stroke={C.text} strokeWidth={1.2} fill={C.white} />
        : <Line key={i} x1={shape.from![0]} y1={shape.from![1]} x2={shape.to![0]} y2={shape.to![1]} stroke={C.muted} strokeWidth={0.8} strokeDasharray={shape.dashed ? '3 3' : undefined} />)}
      {callouts(input).map(c => (
        <G key={c.pointId}>
          <Line x1={c.from[0]} y1={c.from[1]} x2={c.to[0]} y2={c.to[1]} stroke={C.accent} strokeWidth={1.4} />
          <Circle cx={c.badge[0]} cy={c.badge[1]} r={7} fill={C.accent} />
          <Text x={c.badge[0] - 3} y={c.badge[1] + 3} style={{ fontSize: 8, fill: C.white }}>{c.ref}</Text>
        </G>
      ))}
    </Svg>
  )
}

function Footer({ data }: { data: TechPackData }) {
  return (
    <View style={s.footer} fixed>
      <Text>{[data.brand, data.designName].filter(Boolean).join(' · ')} · {data.generatedOn}</Text>
      <Text>Made with KIDSTUDIO AI</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  )
}

export default function TechPackDocument({ data, images }: { data: TechPackData; images: TechPackImages }) {
  const open = data.open.length
  const m = data.measurements
  return (
    <Document title={`${data.designName} — tech pack`} author={data.brand ?? 'KIDSTUDIO AI'} subject="Tech pack">
      <Page size="A4" style={s.page}>
        <Text style={[s.muted, { fontSize: 8, letterSpacing: 1 }]}>{(data.brand ?? 'KIDSTUDIO AI').toUpperCase()} · TECH PACK</Text>
        <Text style={s.h1}>{data.designName}</Text>
        <Text style={s.muted}>{data.garment} · {data.generatedOn}</Text>

        <View style={s.banner}>
          <Text style={s.bold}>{open ? `NOT READY FOR PRODUCTION: ${open} item(s) to be confirmed` : 'All details in this document are filled in'}</Text>
          <Text style={s.muted}>Values marked TO BE CONFIRMED (TBC) have not been approved. See the checklist on the last page.</Text>
        </View>

        <View style={s.twoCol}>
          {images.thumbnail && (
            <View>
              <Image src={images.thumbnail} style={s.picture} />
              <Text style={[s.muted, { fontSize: 7, marginTop: 2 }]}>Computer preview — not to scale</Text>
            </View>
          )}
          <View style={{ flex: 1 }}><Table rows={data.spec} /></View>
        </View>

        <Text style={s.h2}>Fabric</Text>
        <View style={s.twoCol}>
          {images.fabric && <Image src={images.fabric} style={{ width: 90, height: 90, objectFit: 'cover' }} />}
          <View style={{ flex: 1 }}>
            <Text style={[s.bold, { marginBottom: 3 }]}>{data.fabric.name}{data.fabric.plain ? ' (plain)' : ''}</Text>
            <Table rows={data.fabric.rows} />
          </View>
        </View>

        <Text style={s.h2}>Colourway</Text>
        {data.colourways.map(way => (
          <View key={way.name} wrap={false}>
            <View style={[s.twoCol, { alignItems: 'center', marginTop: 4 }]}>
              {images.fabrics?.[way.fabricId ?? ''] && <Image src={images.fabrics[way.fabricId!]!} style={{ width: 36, height: 36, objectFit: 'cover' }} />}
              <Text style={s.bold}>{way.name} · {way.fabric}</Text>
            </View>
            {way.swatches.map(sw => (
              <View key={sw.label} style={[s.row, { alignItems: 'center', paddingVertical: 2 }]}>
                {sw.hex ? <View style={[s.swatch, { backgroundColor: sw.hex }]} /> : <View style={s.swatch} />}
                <Text style={{ width: 120 }}>{sw.label}</Text>
                {sw.hex ? <Text>{sw.hex.toUpperCase()} (screen colour; supplier code to be confirmed)</Text> : <Text style={s.tbc}>{TBC}</Text>}
              </View>
            ))}
          </View>
        ))}
        <Footer data={data} />
      </Page>

      <Page size="A4" style={s.page}>
        <Text style={s.h2}>Bill of materials</Text>
        <View style={s.head}><Text style={s.first}>Item</Text><Text style={[s.value, s.bold]}>Detail</Text><Text style={[s.cell, s.bold]}>Quantity</Text></View>
        {data.bom.map(line => (
          <View key={line.item + line.detail} style={s.row} wrap={false}>
            <Text style={s.first}>{line.item}</Text>
            <Text style={s.value}>{line.detail}</Text>
            <View style={s.cell}><Value value={line.quantity} short /></View>
          </View>
        ))}
        <Footer data={data} />
      </Page>

      <Page size="A4" style={s.page}>
        <Text style={s.h2}>Technical drawing</Text>
        <Text style={s.muted}>Front flat, schematic. NOT TO SCALE: it shows the parts of the garment and where each measurement is taken. Letters match the “Ref” column of the measurement table.</Text>
        <View style={{ alignItems: 'center', marginTop: 10 }}><FlatDrawing data={data} /></View>
        {data.measurements.state === 'approved'
          ? data.measurements.rows.filter(r => r.ref).map(r => <Text key={r.pointId} style={{ marginBottom: 2 }}><Text style={s.ref}>{r.ref}  </Text>{r.label}{r.how ? ` — ${r.how}` : ''}</Text>)
          : <Text style={s.tbc}>Measurement points are TO BE CONFIRMED: no approved size chart is linked.</Text>}
        <Text style={[s.muted, { marginTop: 8 }]}>Buttons are not drawn because their number is to be confirmed. The back view and construction details are not included in this version.</Text>
        <Footer data={data} />
      </Page>

      <Page size="A4" orientation="landscape" style={s.page}>
        <Text style={s.h2}>Measurements</Text>
        {m.state === 'none' ? (
          <View style={s.banner}>
            <Text style={[s.tbc, { marginBottom: 2 }]}>{TBC}</Text>
            <Text>{m.reason} No measurements are printed until an approved size chart is linked to this design.</Text>
          </View>
        ) : (
          <>
            <Text style={s.muted}>
              From size chart “{m.chartLabel}”, approved {m.approvedOn ?? '(date not recorded)'}. All values in {m.unit === 'cm' ? 'cm' : 'inches'}
              {m.unit === 'cm' ? ' (to 0.1 cm)' : ' (to the nearest ⅛ inch)'}. “c” marks a value calculated from a base size and grading steps.
            </Text>
            <View style={[s.head, { marginTop: 6 }]}>
              <Text style={[s.ref, s.bold]}>Ref</Text>
              <Text style={[s.first, s.bold]}>Measurement</Text>
              <Text style={[s.how, s.bold]}>How to measure</Text>
              {m.sizes.map(size => <Text key={size} style={[s.cell, s.bold]}>{size}</Text>)}
            </View>
            {m.rows.map(row => (
              <View key={row.pointId} style={s.row} wrap={false}>
                <Text style={s.ref}>{row.ref ?? ''}</Text>
                <Text style={s.first}>{row.label}</Text>
                <View style={s.how}>{row.how ? <Text>{row.how}</Text> : <Text style={s.tbc}>TBC</Text>}</View>
                {row.cells.map((cell, i) => (
                  <View key={i} style={s.cell}>
                    {cell ? <Text>{cell.text}{cell.source === 'calculated' ? ' c' : ''}</Text> : <Text style={s.tbc}>TBC</Text>}
                  </View>
                ))}
              </View>
            ))}
            {m.missing > 0 && <Text style={[s.tbc, { marginTop: 6 }]}>{m.missing} value(s) are TO BE CONFIRMED (TBC). Do not produce those sizes until they are filled in and approved.</Text>}
            <Text style={[s.muted, { marginTop: 6 }]}>
              Every calculated value follows from the base size and steps in the approved chart; typed and photo-read values were
              checked by the owner before approval.
            </Text>
          </>
        )}
        <Footer data={data} />
      </Page>

      <Page size="A4" orientation="landscape" style={s.page}>
        <Text style={s.h2}>Logo placement</Text>
        {data.logos.length === 0 && <Text>This design has no logo.</Text>}
        {data.logos.map((logo, index) => (
          <View key={index} style={{ marginBottom: 12 }} wrap={false}>
            <View style={s.twoCol}>
              {images.logos[logo.logoId] && <Image src={images.logos[logo.logoId]!} style={{ width: 60, height: 60, objectFit: 'contain' }} />}
              <View style={{ flex: 1 }}>
                <Text style={s.bold}>{logo.logoName} — {logo.position}</Text>
                <Text>Method: {logo.method ?? <Text style={s.tbc}>{TBC}</Text>}
                  {logo.colourCount ? ` · up to ${logo.colourCount} colours (preview setting)` : ''}</Text>
                {logo.patch && <Text>Patch: {logo.patch}</Text>}
                {logo.referenceText && <Text style={s.muted}>{logo.referenceText}</Text>}
              </View>
            </View>
            {logo.note && <Text style={[s.tbc, { marginVertical: 4 }]}>{logo.note}</Text>}
            {logo.sizes.length > 0 && (
              <View style={{ marginTop: 4 }}>
                <View style={s.head}>
                  <Text style={[s.first, s.bold, { width: 90 }]}>Size</Text>
                  {['Width', 'Height', 'Down', 'Across'].map(h => <Text key={h} style={[s.cell, s.bold]}>{h}</Text>)}
                </View>
                {logo.sizes.map(size => (
                  <View key={size.size} style={s.row}>
                    <Text style={[s.first, { width: 90 }]}>{size.size}</Text>
                    {[size.width, size.height, size.down, size.across].map((v, i) => <View key={i} style={s.cell}><Value value={v} short /></View>)}
                  </View>
                ))}
              </View>
            )}
          </View>
        ))}
        <Text style={[s.muted, { marginTop: 4 }]}>
          Sizes and positions are the approved placement standards for each size. The positions seen in the computer preview are not used.
        </Text>
        <Footer data={data} />
      </Page>

      <Page size="A4" style={s.page}>
        <Text style={s.h2}>Production notes</Text>
        {data.notes.map(note => <Text key={note} style={{ marginBottom: 4 }}>• {note}</Text>)}
        <Text style={s.h2}>To be confirmed before production</Text>
        {data.open.length === 0 ? <Text>Nothing outstanding.</Text> : data.open.map(item => <Text key={item} style={{ marginBottom: 3 }}>☐ {item}</Text>)}
        <Footer data={data} />
      </Page>
    </Document>
  )
}
