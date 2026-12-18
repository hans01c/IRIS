#!/bin/tcsh
# sta_pex.csh -- signoff timing of the routed chip core (Ana's APR v8) with new macro .lib files,
# without redoing place and route. TO CONFIRM on UG: written for the foundation flow of
# scripts/full_chip_flow/5_apr (Innovus 18), not yet run.
#
# Run in a COPY of Ana's apr folder, after her run (it has DBS/signoff.enc and DBS/signoff.enc.dat):
#   cd <copy>/apr
#   tcsh <repo>/scripts/dm_macro/sta_pex.csh base          # first: the old libs, must give Ana's
#                                                            # numbers (SS setup +0.024 ns)
#   tcsh <repo>/scripts/dm_macro/sta_pex.csh <libdir>      # then: <libdir>/macros_pex_{wc,tc,bc}.lib
#                                                            # (pex_lib.py merge)
# What it does with <libdir>:
#   1. copies DBS/signoff.enc(.dat) to DBS/pex.enc(.dat); the original stays untouched;
#   2. in the copy, every text reference to macros_v8_<c>.lib points to <libdir>/macros_pex_<c>.lib,
#      and any copy of macros_v8_<c>.lib stored inside the .dat is overwritten with the new one;
#   3. runs sta_pex.tcl in Innovus: the extraction and signoff timing of post_signoff.tcl in every
#      view, plus the worst paths into and out of each macro.
# Output: RPT/pex/ (or RPT/pex_base/). The *.rpt path reports list standard cells with their delays
# (TSMC library data): keep them on UG. RPT/pex*/summary.txt has only slacks: that goes to the repo.
if ( $#argv != 1 ) then
    echo "usage: tcsh sta_pex.csh base | <dir with macros_pex_wc.lib macros_pex_tc.lib macros_pex_bc.lib>"; exit 1
endif
set here = `pwd`
set tcl = `dirname $0`
set tcl = `cd $tcl && pwd`/sta_pex.tcl
if ( ! -e $tcl ) then
    echo "missing $tcl"; exit 1
endif
if ( ! -e DBS/signoff.enc || ! -d DBS/signoff.enc.dat ) then
    echo "no DBS/signoff.enc(.dat) here: run this in (a copy of) the apr folder after make all"; exit 1
endif
if ( "$1" == "base" ) then
    setenv STA_DB DBS/signoff.enc
    setenv STA_OUT RPT/pex_base
    setenv STA_EXPECT v8
else
    set new = `cd $1 && pwd`
    foreach c ( wc tc bc )
        if ( ! -e $new/macros_pex_$c.lib ) then
            echo "missing $new/macros_pex_$c.lib (pex_lib.py merge)"; exit 1
        endif
    end
    echo "[1/3] copy the database"
    rm -rf DBS/pex.enc DBS/pex.enc.dat
    cp -r DBS/signoff.enc.dat DBS/pex.enc.dat
    sed -e 's/signoff\.enc\.dat/pex.enc.dat/g' DBS/signoff.enc > DBS/pex.enc
    echo "[2/3] point the copy to the new macro .lib"
    set nref = 0
    foreach f ( `grep -rlI 'macros_v8_' DBS/pex.enc.dat` )
        sed -i -E "s#[^ \"{}]*macros_v8_(wc|tc|bc)\.lib#$new/macros_pex_\1.lib#g" $f
        echo "  references changed in $f"
        @ nref++
    end
    foreach c ( wc tc bc )
        foreach f ( `find DBS/pex.enc.dat -name "macros_v8_$c.lib*"` )
            if ( "$f:e" == "gz" ) then
                gzip -c $new/macros_pex_$c.lib > $f
            else
                cp -f $new/macros_pex_$c.lib $f
            endif
            echo "  stored copy replaced: $f"
            @ nref++
        end
    end
    if ( $nref == 0 ) then
        echo "no reference to macros_v8_*.lib inside DBS/pex.enc.dat: look with grep -r macros_v8 DBS"; exit 1
    endif
    setenv STA_DB DBS/pex.enc
    setenv STA_OUT RPT/pex
    setenv STA_EXPECT pex
endif
cd ..
if ( -e setup.csh ) source setup.csh > /dev/null
cd $here
mkdir -p LOG $STA_OUT
echo "[3/3] Innovus signoff timing, `date` (log: LOG/sta_$STA_EXPECT.log)"
innovus -no_gui -overwrite -files $tcl -log LOG/sta_$STA_EXPECT >& /dev/null
if ( -e $STA_OUT/summary.txt ) then
    cat $STA_OUT/summary.txt
else
    echo "no $STA_OUT/summary.txt: see LOG/sta_$STA_EXPECT.log"; exit 1
endif
