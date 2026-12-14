#!/usr/bin/env python3
"""gds_cells.py - which cells a GDS file would create on XStream In, before importing it.

Usage (UG or laptop):  python3 gds_cells.py <file.gds> [library]
                       e.g. python3 ~/CRN65GP/full_chip/gds_cells.py out/cim_core.gds final_project_lib

Prints the structures the file defines (XStream In creates one cell for each) and the ones it only
references (XStream In takes them from the Ref Lib File libraries, e.g. the memory macros and
digital_top from final_project_lib). Then prints a CIW line that lists every defined structure that
already exists as a cell in [library] (default final_project_lib): importing into that library
would overwrite those cells, so each one must be deleted first (or the import goes elsewhere).
Reads only the GDS record headers; nothing is written.
"""
import struct
import sys

STRNAME, SNAME, ENDLIB = 0x06, 0x12, 0x04


def cells(path):
    defined, refs = [], set()
    with open(path, "rb") as f:
        while True:
            head = f.read(4)
            if len(head) < 4:
                break
            size, rtype, _ = struct.unpack(">HBB", head)
            if size < 4:
                break
            data = f.read(size - 4)
            if rtype == STRNAME:
                defined.append(data.rstrip(b"\0").decode("ascii", "replace"))
            elif rtype == SNAME:
                refs.add(data.rstrip(b"\0").decode("ascii", "replace"))
            elif rtype == ENDLIB:
                break
    return defined, sorted(refs - set(defined))


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    lib = sys.argv[2] if len(sys.argv) > 2 else "final_project_lib"
    defined, only_ref = cells(sys.argv[1])
    print(f"defined ({len(defined)}): {' '.join(defined)}")
    print(f"referenced, not defined ({len(only_ref)}): {' '.join(only_ref)}")
    names = " ".join(f'"{c}"' for c in defined)
    print("CIW check (prints CLASH for every defined cell that already exists; nothing printed = safe):")
    print(f'foreach(c list({names}) when(ddGetObj("{lib}" c) printf("CLASH %s/%s: %L\\n" "{lib}" c '
          f'ddGetObj("{lib}" c)~>views~>name)))')
    return 0


if __name__ == "__main__":
    sys.exit(main())
