#######################################################################
# Define innovus configure settings ...
#-----------------------------------------------------------------
#set vars(buffer_tie_assign)                        ""
#set vars(delay_cells)                              ""
#set vars(cts_cell_list)                            ""
#set vars(clock_gate_cells)                         ""
#set vars(spare_cells)                              ""
#set vars(verify_litho)                             ""
#set vars(lpa_tech_file)                            ""
#set vars(acceptable_wns)                           ""
#set vars(report_run_time)                          ""
#set vars(final_always_source_tcl)                  ""
#set vars(pre_pin_assign_tcl)                       ""
#set vars(post_pin_assign_tcl)                      ""
#set vars(pre_partition_tcl)                        ""
#set vars(post_partition_tcl)                       ""
#set vars(pre_assemble_tcl)                         ""
#set vars(post_assemble_tcl)                        ""
#set vars(pre_signoff_tcl)                          ""
#set vars(post_signoff_tcl)                         ""
#set vars(abort)                                    ""
#set vars(catch_errors)                             ""
#set vars(save_on_catch)                            ""
#set vars(mail,to)                                  ""
#set vars(mail,steps)                               ""
#set vars(tags,verbose)                             ""
#set vars(tags,verbosity_level)                     ""

set vars(clock_gate_aware)                         FALSE
set vars(clock_gate_clone)                         FALSE
set vars(useful_skew)                              FALSE
#set vars(skew_buffers)                             ""
#set vars(critical_range)                           ""
set vars(preserve_assertions)                      FALSE
set vars(fix_hold)                                 TRUE
set vars(fix_hold_ignore_ios)                      FALSE
set vars(fix_hold_allow_tns_degradation)           TRUE
set vars(resize_shifter_and_iso_insts)             FALSE
set vars(assign_buffer)                            FALSE
set vars(high_timing_effort)                       FALSE
#set vars(dont_use_list)                            ""
#set vars(use_list)                                 ""

set vars(route_clock_nets)                         TRUE
set vars(clock_eco)                                none

set vars(no_pre_place_opt)                         FALSE
set vars(in_place_opt)                             FALSE
set vars(place_io_pins)                            FALSE
# [dtop] CTS keeps the clock source latency as it is (no negative source latency to make I/O and
# max-delay paths look as if the clock were ideal): the digital top sits directly behind the pads,
# so I/O timing must include the real clock insertion delay, as PrimeTime sees it.
set vars(update_io_latency)                        false
set vars(tie_cells)                                "TIEH TIEL"
set vars(filler_cells)                             "FILL1 FILL2 FILL4 FILL8 FILL16 FILL32 FILL64"
#set vars(welltaps)                                 ""
#set vars(itag_cells)                               ""
#set vars(itag_rows)                                ""
set vars(congestion_effort)                        medium
set vars(welltaps,checkerboard)                    FALSE
#set vars(welltaps,verify_rule)                     ""
#set vars(pre_endcap)                               ""
#set vars(post_endcap)                              ""
#set vars(welltaps,max_gap)                         ""
#set vars(welltaps,cell_interval)                   ""


#######################################################################
# Define user plug-ins scripts ...
#-----------------------------------------------------------------
# [dtop] v6: crosstalk-aware delay calculation in post-route optimization and signoff (the flow
# default is false; with the QRC coupling caps, x2.08 vs the captables, PrimeTime-SI found FF hold
# -9 ps from crosstalk on CS_N that the non-SI optimization could not see)
set vars(enable_si_aware)                          true
# [dtop] re-apply the OCV derates in every step (after the step restores the database)
set vars(always_source_tcl)           PLUG/INNOVUS/always_source.tcl
# set vars(final_always_source_tcl)     PLUG/INNOVUS/final_always_source.tcl
# set vars(pre_init_tcl)                PLUG/INNOVUS/pre_init.tcl
# set vars(post_init_tcl)               PLUG/INNOVUS/post_init.tcl
set vars(pre_place_tcl)               PLUG/INNOVUS/pre_place.tcl
# set vars(place_tcl)                   PLUG/INNOVUS/place.tcl
# [dtop] checks after placement
set vars(post_place_tcl)              PLUG/INNOVUS/post_place.tcl
# set vars(pre_prects_tcl)              PLUG/INNOVUS/pre_prects.tcl
# set vars(post_prects_tcl)             PLUG/INNOVUS/post_prects.tcl
# set vars(pre_cts_tcl)                 PLUG/INNOVUS/pre_cts.tcl
# set vars(cts_tcl)                     PLUG/INNOVUS/cts.tcl
# set vars(post_cts_tcl)                PLUG/INNOVUS/post_cts.tcl
# set vars(pre_postcts_tcl)             PLUG/INNOVUS/pre_postcts.tcl
# set vars(post_postcts_tcl)            PLUG/INNOVUS/post_postcts.tcl
# set vars(pre_route_tcl)               PLUG/INNOVUS/pre_route.tcl
# set vars(post_route_tcl)              PLUG/INNOVUS/post_route.tcl
# set vars(pre_postcts_hold_tcl)        PLUG/INNOVUS/pre_postcts_hold.tcl
# set vars(post_postcts_hold_tcl)       PLUG/INNOVUS/post_postcts_hold.tcl
# set vars(pre_postroute_tcl)           PLUG/INNOVUS/pre_postroute.tcl
# [dtop] v7: second post-route hold pass on the real routing, all three hold views
set vars(post_postroute_tcl)          PLUG/INNOVUS/post_postroute.tcl
# set vars(pre_postroute_hold_tcl)      PLUG/INNOVUS/pre_postroute_hold.tcl
# set vars(post_postroute_hold_tcl)     PLUG/INNOVUS/post_postroute_hold.tcl
# set vars(pre_signoff_tcl)             PLUG/INNOVUS/pre_signoff.tcl
set vars(post_signoff_tcl)            PLUG/INNOVUS/post_signoff.tcl

