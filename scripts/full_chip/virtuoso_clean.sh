#!/bin/sh
# virtuoso_clean.sh - start Virtuoso in a clean environment, for File -> Import -> Verilog.
#
# In a Virtuoso started by startCds (or by an alias such as ams1388), Verilog In fails with
# VERILOGIN-540 "visadev load failed" (12/13): ihdl uses the xmvlog that comes with IC 6.1.7 but takes
# its library path from the INCISIVE that ~/.cshrc / startCds load, and that INCISIVE has no
# libvisadev.so. This script drops the whole environment, loads only IC617 and Calibre, sets the
# CMC_TECH that startCds -t ic6-crn65gp would set (the first line of ~/CRN65GP/cds.lib needs it),
# and starts virtuoso in ~/CRN65GP. Use that session for Verilog In only (reports/full_chip/README.md,
# section 3); XStream In, layout, Calibre and AMS stay in the usual sessions.
#
# Usage on UG (any shell):  sh ~/CRN65GP/full_chip/virtuoso_clean.sh &
exec env -i HOME="$HOME" USER="$USER" LOGNAME="${LOGNAME:-$USER}" DISPLAY="$DISPLAY" \
    TERM="${TERM:-xterm}" CDS_LIC_FILE="$CDS_LIC_FILE" PATH=/usr/local/bin:/usr/bin:/bin \
    tcsh -f -c 'source /CMC/tools/CSHRCs/Cadence.IC617; source /CMC/tools/CSHRCs/Mentor.Calibre; setenv CMC_TECH /CMC/kits/tsmc_65nm/CRN65GP-OA/PDK_OA; setenv CMCcdsTech ic6-crn65gp; cd ~/CRN65GP; exec virtuoso'
