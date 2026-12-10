"""Design-rule numbers used by the macro builder's checks and via pads.
They come from the TSMC 65 nm rule deck, so they are not in the repo.
Copy this file to tech_local.py (git-ignored) and fill in every value in um."""
SPACE = {'M1': None, 'M2': None, 'M3': None, 'M4': None, 'M5': None, 'M6': None,
         'NW': None, 'PP': None, 'NP': None, 'OD': None, 'PO': None}   # same-layer spacing
AREA = {'M1': None, 'M2': None, 'M3': None, 'M4': None, 'M5': None, 'M6': None}   # minimum area (um2)
MINW = {'M1': None, 'M2': None, 'M3': None, 'M4': None, 'M5': None, 'M6': None}   # minimum width
CUT = None        # half of the via cut size
ENC = None        # via enclosure used for the via pads, all sides
VIA_CUT = None    # via cut size
VIA_SP = None     # via cut to cut spacing
WIDE_W = None     # wide metal: width above this ...
WIDE_RUN = None   # ... and parallel run above this ...
WIDE_S = None     # ... needs at least this spacing
JOG_MIN = None    # a pad end is flush with the line end or at least this far from it
