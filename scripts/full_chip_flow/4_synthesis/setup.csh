#!/bin/csh

# Enter your design name here and then source this file
setenv DESIGN_NAME "cim_chip_core"

# Do not change
setenv DESIGN_ROOT `pwd`

# Source tool CSHRCs
if ( -e /CMC/tools ) then
    source /CMC/tools/CSHRCs/Cadence.IC617
    source /CMC/tools/CSHRCs/Cadence.SOC
    source /CMC/tools/CSHRCs/MMSIM.72
    source /CMC/tools/CSHRCs/Cadence.EXT
    source /CMC/tools/CSHRCs/Synopsys.2017.09
    source /CMC/tools/CSHRCs/Cadence.INNOVUS.18
    source /CMC/tools/CSHRCs/Synopsys.Formality
    source /CMC/tools/CSHRCs/Mentor.Calibre
    source /CMC/tools/CSHRCs/Cadence.INCISIVE.15
    source /CMC/tools/CSHRCs/Cadence.IUS.820
    source /CMC/tools/CSHRCs/Mentor.Modelsim10.7c
endif

if ( $?prompt ) then
    if ( ! $?ECE1388_PROMPT_SET ) then
        set prompt = "[ece1388_${DESIGN_NAME}] $prompt"
        setenv ECE1388_PROMPT_SET 1
    endif
endif

echo "ECE1388 Digital Flow initialized"
echo "DESIGN_ROOT = $DESIGN_ROOT"
echo "DESIGN_NAME = $DESIGN_NAME"
