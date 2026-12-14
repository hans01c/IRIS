#!/bin/bash
# pf_setup.sh -- one-time padframe setup in ~/CRN65GP
#   1. check that the I/O, bond-pad and std-cell library folders exist
#   2. unpack PadFrame.zip into ~/CRN65GP/PadFrame (skipped if that folder exists)
#   3. add the library DEFINEs that cds.lib does not have yet (cds.lib is backed up first)
#   4. check that the TSMC application notes are there
# Run in the VNC terminal:  bash ~/CRN65GP/pf_setup.sh
# Nothing else is changed; running it twice adds nothing the second time.
set -u
umask 027
W=$HOME/CRN65GP
CDS=$W/cds.lib
cd "$W" || { echo "FAIL: no folder $W"; exit 1; }
[ -f "$CDS" ] || { echo "FAIL: no $CDS"; exit 1; }

NAMES="tpfn65gpgv2od3 tpan65gpgv2od3 tpbn65v tcbn65gplus PadFrame"
lib_path() {
  case "$1" in
    tpfn65gpgv2od3) echo /CMC/kits/tsmc_65nm_libs/OA_libs/tpfn65gpgv2od3/tpfn65gpgv2od3_200c/TSMCHOME/digital/Back_End/cdk_OA/tpfn65gpgv2od3 ;;
    tpan65gpgv2od3) echo /CMC/kits/tsmc_65nm_libs/OA_libs/tpan65gpgv2od3/tpan65gpgv2od3_200b/TSMCHOME/digital/Back_End/cdk_OA/tpan65gpgv2od3 ;;
    tpbn65v)        echo /CMC/kits/tsmc_65nm_libs/OA_libs/tpbn65v/tpbn65v_200b/TSMCHOME/digital/Back_End/cdk_OA/tpbn65v ;;
    tcbn65gplus)    echo /CMC/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/tcbn65gplus_200a/TSMCHOME/digital/Back_End/cdk_OA/tcbn65gplus ;;
    PadFrame)       echo "$W/PadFrame" ;;
  esac
}
T0=$(date +%s)
step() { echo; echo "[step $1/4  $2%  $(( $(date +%s) - T0 )) s] $3"; }
NFAIL=0

step 1 0 "library folders"
for n in $NAMES; do
  p=$(lib_path "$n")
  [ "$n" = PadFrame ] && continue
  if [ -d "$p" ]; then echo "  OK    $n"; else echo "  FAIL  $n: folder not found: $p"; NFAIL=$((NFAIL+1)); fi
done

step 2 25 "PadFrame library"
if [ -d "$W/PadFrame" ]; then
  echo "  OK    $W/PadFrame already exists (not touched)"
elif [ -f "$W/PadFrame.zip" ]; then
  echo "  PadFrame.zip md5 $(md5sum "$W/PadFrame.zip" | cut -d' ' -f1)"
  if command -v unzip >/dev/null 2>&1; then
    unzip -q "$W/PadFrame.zip" -d "$W"
  else
    python3 -I -m zipfile -e "$W/PadFrame.zip" "$W"
  fi
  for f in PadFrame/cdsinfo.tag PadFrame/2x2/layout/layout.oa PadFrame/DigAna/layout/layout.oa PadFrame/DigAna/schematic/sch.oa; do
    if [ -f "$W/$f" ]; then echo "  OK    $f"; else echo "  FAIL  missing $f"; NFAIL=$((NFAIL+1)); fi
  done
else
  echo "  FAIL  no $W/PadFrame.zip (scp it from the Mac first)"; NFAIL=$((NFAIL+1))
fi

step 3 50 "cds.lib DEFINEs"
# files to search: cds.lib and the files it INCLUDEs (one level)
FILES="$CDS"
while read -r kw inc _; do
  inc="${inc/#\~/$HOME}"
  case "$inc" in *'$'*) inc=$(eval "echo \"$inc\"" 2>/dev/null) ;; esac
  [ -f "$inc" ] && FILES="$FILES $inc"
done < <(grep -E '^[[:space:]]*(SOFT)?INCLUDE[[:space:]]' "$CDS")
ADD=""
for n in $NAMES; do
  want=$(lib_path "$n")
  hit=$(grep -hE "^[[:space:]]*DEFINE[[:space:]]+$n[[:space:]]" $FILES 2>/dev/null | head -1)
  if [ -n "$hit" ]; then
    have=$(echo "$hit" | awk '{print $3}')
    have="${have/#\~/$HOME}"
    if [ "$have" = "$want" ]; then echo "  OK    $n already defined"
    else echo "  WARN  $n already defined with another path: $have (left as is)"; fi
  else
    ADD="$ADD $n"
  fi
done
if [ -n "$ADD" ]; then
  BAK="$CDS.bak_pf_$(date +%m%d_%H%M%S)"
  cp -p "$CDS" "$BAK"
  echo "  backup: $BAK"
  {
    echo ""
    echo "# padframe libraries (added by pf_setup.sh $(date +%Y-%m-%d))"
    for n in $ADD; do echo "DEFINE $n $(lib_path "$n")"; done
  } >> "$CDS"
  for n in $ADD; do echo "  ADDED $n"; done
else
  echo "  nothing to add"
fi

step 4 75 "TSMC application notes"
for f in Standard_IO_App_Note.pdf Standard_IO_App_Note_Addendum.pdf Analog_IO_App_Note.pdf; do
  p=/CMC/kits/tsmc65nm/TSMC_Application_Notes/$f
  if [ -f "$p" ]; then echo "  OK    $p"; else echo "  MISS  $p"; fi
done

echo
echo "[done  100%  $(( $(date +%s) - T0 )) s]  FAIL count: $NFAIL"
echo "cds.lib now has:"
grep -nE "^[[:space:]]*DEFINE[[:space:]]+(tpfn65gpgv2od3|tpan65gpgv2od3|tpbn65v|tcbn65gplus|PadFrame)[[:space:]]" "$CDS" | awk '{print "  " $1, $2, $3}'
