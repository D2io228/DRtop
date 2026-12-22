"""Bookmarks and metadata for the finished PDF."""
import json, os, sys
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); src = os.path.join(root, 'Yeezus.pdf')
w = PdfWriter(clone_from=PdfReader(src)); parent = None
for name, page, lv in json.load(open(os.path.join(root, 'build/outline.json'))):
    if lv == 1: parent = w.add_outline_item(name, page)
    else: w.add_outline_item(name, page, parent=parent)
w.add_metadata({'/Title': 'Yeezus: власть, желание и человек внутри машины', '/Subject': 'Иллюстрированный разбор альбома Kanye West «Yeezus» (2013)', '/Keywords': 'Yeezus, Kanye West, разбор альбома'})
w._root_object[NameObject('/PageMode')] = NameObject('/UseOutlines'); w.write(src + '.tmp'); os.replace(src + '.tmp', src)
r = PdfReader(src); links = sum(1 for p in r.pages for a in (p.get('/Annots') or []) if a.get_object().get('/Subtype') == '/Link')
print('pages', len(r.pages), 'outline', sum(1 for _ in json.load(open(os.path.join(root, 'build/outline.json')))), 'links', links, f'{os.path.getsize(src) / 1e6:.1f}MB')
