#!/usr/bin/env python3
"""Turns text/*.txt into the sample PDFs of `npm run bench:pdf`, the way students get them: exported from Word and PowerPoint, typeset in
two columns, or printed from a browser. Only needed when a text changes: the PDFs are kept in pdf/.

Usage: python3 make.py [name ...]      needs LibreOffice, python-docx, python-pptx and reportlab"""
import re, subprocess, sys, tempfile
from pathlib import Path
from html import escape

HERE = Path(__file__).parent
OUT = HERE / 'pdf'


def read(path):
    """-> { title, style, set, head, foot, rows: [(kind, text)] }"""
    doc = {'rows': [], 'head': '', 'foot': '', 'id': path.stem}
    for line in path.read_text(encoding='utf8').splitlines():
        m = re.match(r'(title|set|style|head|foot): (.*)', line)
        if m and not doc['rows']:
            doc[m[1]] = m[2]
            continue
        line = line.replace('^', '')
        for mark, kind in (('# ', 'h1'), ('## ', 'h2'), ('-- ', 'li2'), ('- ', 'li'), ('| ', 'row'), ('~ ', 'note')):
            if line.startswith(mark):
                doc['rows'].append((kind, line[len(mark):]))
                break
        else:
            if line.strip():
                doc['rows'].append(('num' if re.match(r'(\d+|[a-z])[.)] ', line) else 'p', line))
    return doc


def tables(rows):
    """Table rows that follow each other become one table."""
    out = []
    for kind, text in rows:
        if kind == 'row':
            cells = [c.strip() for c in text.split('|')]
            if out and out[-1][0] == 'table':
                out[-1][1].append(cells)
            else:
                out.append(('table', [cells]))
        else:
            out.append((kind, text))
    return out


def office(path):
    subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', str(OUT), str(path)], check=True, stdout=subprocess.DEVNULL)


# --------- Word: handouts, tables and outlines
def word(doc, tmp):
    from docx import Document
    from docx.shared import Pt, Inches
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    d = Document()
    d.styles['Normal'].font.name = 'Times New Roman' if doc['style'] == 'outline' else 'Calibri'
    d.styles['Normal'].font.size = Pt(12 if doc['style'] == 'outline' else 11)
    section = d.sections[0]
    if doc['head']:
        section.header.paragraphs[0].text = doc['head']
    foot = section.footer.paragraphs[0]
    foot.add_run(f"{doc['foot']}  Page " if doc['foot'] else 'Page ')
    for kind, text in (('begin', None), (None, 'PAGE'), ('end', None)):
        run = foot.add_run()
        if kind:
            el = OxmlElement('w:fldChar')
            el.set(qn('w:fldCharType'), kind)
        else:
            el = OxmlElement('w:instrText')
            el.text = text
        run._r.append(el)
    outline = doc['style'] == 'outline'
    if outline:
        p = d.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.add_run(doc['title']).bold = True
    else:
        d.add_heading(doc['title'], 0)
    for kind, text in tables(doc['rows']):
        if kind in ('h1', 'h2') and outline:
            d.add_paragraph().add_run(text).bold = True
        elif kind in ('h1', 'h2'):
            d.add_heading(text, 1 if kind == 'h1' else 2)
        elif kind in ('li', 'li2'):
            d.add_paragraph(text, style='List Bullet' if kind == 'li' else 'List Bullet 2')
        elif kind == 'num':
            p = d.add_paragraph(text)
            p.paragraph_format.left_indent = Inches(0.6)
            p.paragraph_format.first_line_indent = Inches(-0.25)
        elif kind == 'table':
            t = d.add_table(rows=0, cols=len(text[0]), style='Table Grid')
            for i, cells in enumerate(text):
                for cell, value in zip(t.add_row().cells, cells):
                    cell.text = ''
                    cell.paragraphs[0].add_run(value).bold = i == 0
            d.add_paragraph()
        elif kind == 'note':
            p = d.add_paragraph()
            p.add_run(text).italic = True
        else:
            p = d.add_paragraph(text)
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    file = tmp / f"{doc['id']}.docx"
    d.save(file)
    office(file)


# --------- PowerPoint: a title and short lines on each slide
def slides(doc, tmp):
    from pptx import Presentation
    from pptx.util import Pt, Inches
    pres = Presentation()
    pres.slide_width, pres.slide_height = Inches(13.333), Inches(7.5)

    def foot(slide, n):
        box = slide.shapes.add_textbox(Inches(0.6), Inches(6.95), Inches(12), Inches(0.4)).text_frame
        box.text = f"{doc['head']}    {n}"
        box.paragraphs[0].runs[0].font.size = Pt(12)
    first = pres.slides.add_slide(pres.slide_layouts[0])
    first.shapes.title.text = doc['title']
    first.placeholders[1].text = doc['head']
    parts = []
    for kind, text in doc['rows']:
        if kind == 'h1':
            parts.append((text, []))
        else:
            parts[-1][1].append((kind, text))
    for n, (title, lines) in enumerate(parts, 2):
        slide = pres.slides.add_slide(pres.slide_layouts[1])
        slide.shapes.title.text = title
        for shape, top, height in zip(slide.placeholders, (0.3, 1.6), (1.1, 5.2)):
            shape.left, shape.top, shape.width, shape.height = Inches(0.7), Inches(top), Inches(11.9), Inches(height)
        body = slide.placeholders[1].text_frame
        for i, (kind, text) in enumerate(lines):
            p = body.paragraphs[0] if i == 0 else body.add_paragraph()
            p.level = 1 if kind == 'li2' else 0
            p.text = text
            p.runs[0].font.size = Pt(20 if kind == 'li2' else 26)
        foot(slide, n)
    file = tmp / f"{doc['id']}.pptx"
    pres.save(file)
    office(file)


# --------- a textbook page in two justified columns with hyphens at line ends
def hyphens(text):
    """Soft hyphens inside long words, so that some lines end inside a word as in a printed book."""
    return re.sub(r'[a-z]{9,}', lambda m: re.sub(r'(?<=[aeiou])(?=[bcdfgklmnprst][aeiou][a-z]{2})', '\u00ad', m[0]), text)


def columns(doc, _tmp):
    from reportlab.lib.pagesizes import A5
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.platypus import BaseDocTemplate, Frame, PageTemplate, Paragraph
    fonts = Path('/usr/share/fonts/truetype/liberation')
    for name, file in (('Body', 'LiberationSerif-Regular'), ('Bold', 'LiberationSans-Bold'), ('Slant', 'LiberationSerif-Italic')):
        pdfmetrics.registerFont(TTFont(name, fonts / f'{file}.ttf'))
    w, h = A5[0], A5[1] * 0.78

    def frame(canvas, page):
        canvas.setFont('Slant', 8)
        canvas.drawString(36, h - 26, doc['head'])
        canvas.drawRightString(w - 36, h - 26, str(100 + page.page))
        canvas.drawCentredString(w / 2, 20, doc['foot'])
    gap = 16
    col = (w - 72 - gap) / 2
    frames = [Frame(36 + i * (col + gap), 36, col, h - 76, 0, 0, 0, 0) for i in range(2)]
    pdf = BaseDocTemplate(str(OUT / f"{doc['id']}.pdf"), pagesize=(w, h), title=doc['title'])
    pdf.addPageTemplates(PageTemplate(frames=frames, onPage=frame))
    body = ParagraphStyle('body', fontName='Body', fontSize=9.5, leading=12, alignment=4, firstLineIndent=10)
    head = ParagraphStyle('head', fontName='Bold', fontSize=11, leading=13.5, spaceBefore=9, spaceAfter=4)
    title = ParagraphStyle('title', fontName='Bold', fontSize=17, leading=20, spaceAfter=8)
    note = ParagraphStyle('note', fontName='Slant', fontSize=8, leading=9.5, spaceBefore=4, spaceAfter=6)
    story = [Paragraph(doc['title'], title)]
    for kind, text in doc['rows']:
        style = {'h1': head, 'h2': head, 'note': note}.get(kind, body)
        story.append(Paragraph(escape(hyphens(text) if style is body else text), style))
    pdf.build(story)


# --------- printed from a browser: reviewers with bold words, and notes in one font size
BROWSER = """const { chromium } = require('playwright'); const [,, html, pdf] = process.argv;
(async () => { const b = await chromium.launch(); const p = await b.newPage(); await p.goto('file://' + html); await p.pdf({ path: pdf, format: 'A4', margin: { top: '22mm', bottom: '20mm', left: '24mm', right: '24mm' } }); await b.close(); })();"""


def browser(doc, tmp):
    terms = doc['style'] == 'terms'
    body = [f"<h1>{escape(doc['title'])}</h1>" if terms else f"<p><b>{escape(doc['title'])}</b></p>"]
    for kind, text in doc['rows']:
        html = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', escape(text, quote=False))
        plain_head = kind == 'p' and not terms and len(text) < 50 and not text.endswith('.')
        tag = {'h1': 'h2', 'h2': 'h3', 'li': 'li'}.get(kind, 'p')
        body.append(f'<p><b>{html}</b></p>' if plain_head else f'<{tag}>{html}</{tag}>')
    page = re.sub(r'(<li>.*?</li>)(?:\n(?!<li>)|$)', r'\1</ul>\n', re.sub(r'(?<!</li>\n)<li>', '<ul><li>', '\n'.join(body)))
    css = 'font:11pt/1.35 Arial;' if terms else 'font:12pt/1.5 "Liberation Serif";'
    file = tmp / f"{doc['id']}.html"
    file.write_text(f'<!doctype html><meta charset="utf8"><title>{escape(doc["title"])}</title><style>body{{{css}margin:0}}h1{{font-size:18pt}}h2{{font-size:13pt}}p{{margin:0 0 8pt}}</style>{page}', encoding='utf8')
    script = tmp / 'print.js'
    script.write_text(BROWSER)
    subprocess.run(['node', str(script), str(file), str(OUT / f"{doc['id']}.pdf")], check=True)


MAKERS = {'word': word, 'tables': word, 'outline': word, 'slides': slides, 'columns': columns, 'terms': browser, 'plain': browser}

if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    wanted = sys.argv[1:]
    with tempfile.TemporaryDirectory() as folder:
        for path in sorted((HERE / 'text').glob('*.txt')):
            if not wanted or path.stem in wanted:
                doc = read(path)
                MAKERS[doc['style']](doc, Path(folder))
                print(path.stem)
