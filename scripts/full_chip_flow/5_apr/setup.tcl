global vars
set vars(version)                                  18.1.0

# Custom variables for ECE1388
set DESIGN_ROOT $env(DESIGN_ROOT)
set DESIGN_NAME $env(DESIGN_NAME)
# [dtop] digital top with 3 hard macros (stage 3). Changes from the course setup.tcl are marked [dtop];
# [v8] marks the changes for the real macro layouts (12/07).
set MACRO_DIR $env(HOME)/CRN65GP

#######################################################################
# Define some variables to point to data, libraries, and scripts
#----------------------------------------------------------------------
#set vars(design_root)                              ""
set vars(script_root)                              ./SCRIPTS
set vars(dbs_dir)                                  ./DBS
set vars(rpt_dir)                                  ./RPT


#######################################################################
# Define technology and physical libraries
#-----------------------------------------------------------------
set vars(process)                                   65nm
# [dtop] + macro LEF; [v8] the LEF of the real macro layouts (ws_macro, dm_macro, da_macro)
set vars(lef_files)                                 "/nfs/vrg/cmc/cmc/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/tcbn65gplus_200a/TSMCHOME/digital/Back_End/lef/tcbn65gplus_200a/lef/tcbn65gplus_9lmT2.lef $MACRO_DIR/pd_v8/mac_v8.lef"
#set vars(ilm_list)                                 ""
#set vars(partition_list)                           ""


#######################################################################
# Define the design data
#-----------------------------------------------------------------
# [v8] the synthesis netlist with dagm_macro renamed to da_macro (run_apr.csh makes it)
set vars(netlist)                                  "${DESIGN_ROOT}/apr/${DESIGN_NAME}_v8.v"
set vars(design)                                   ${DESIGN_NAME}
# set vars(fp_file)                                 ""
#set vars(def_files) ""
#set vars(fp_tcl_file) ""
#set vars(fp_tcl_proc)                              ""
#set vars(scan_def) ""
# [dtop] std cells / macros
set vars(power_nets)                               "VDD_DIG VDD_CIM"
# [dtop] one VSS for all
set vars(ground_nets)                              VSS
set vars(honor_pitch)                              FALSE

#set vars(cts_spec) ""
set vars(cts_cells)                                "CKBD1 CKBD2 CKBD3 CKBD4 CKBD6 CKBD8 CKBD12 CKBD16"

set vars(enable_ss)                                false
set vars(flow)                                     mmmc
set vars(enable_ocv)                               pre_postcts


#######################################################################
# Define library sets ...
#-----------------------------------------------------------------
set vars(library_sets)                              "best typical worst"
#set vars(best,si) ""
# [dtop] + macros; [v8] macros_v8_*.lib (make_lib_v8.py: da_macro, real areas)
set vars(best,timing)                               "/nfs/vrg/cmc/cmc/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/tcbn65gplus_200a/TSMCHOME/digital/Front_End/timing_power_noise/NLDM/tcbn65gplus_140b/tcbn65gplusbc.lib $MACRO_DIR/pd_v8/macros_v8_bc.lib"
#set vars(typical,si) ""
# [dtop] + macros; [v8] macros_v8_*.lib (make_lib_v8.py: da_macro, real areas)
set vars(typical,timing)                            "/nfs/vrg/cmc/cmc/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/tcbn65gplus_200a/TSMCHOME/digital/Front_End/timing_power_noise/NLDM/tcbn65gplus_140b/tcbn65gplustc.lib $MACRO_DIR/pd_v8/macros_v8_tc.lib"
#set vars(worst,si) ""
# [dtop] + macros; [v8] macros_v8_*.lib (make_lib_v8.py: da_macro, real areas)
set vars(worst,timing)                              "/nfs/vrg/cmc/cmc/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/tcbn65gplus_200a/TSMCHOME/digital/Front_End/timing_power_noise/NLDM/tcbn65gplus_140b/tcbn65gpluswc.lib $MACRO_DIR/pd_v8/macros_v8_wc.lib"


#######################################################################
# Define rc corners ...
#-----------------------------------------------------------------
set vars(rc_corners)                               "rc_best rc_typical rc_worst"
#set vars(rc_best,qx_lib_file)                      ""
#set vars(rc_best,qx_conf_file)                     ""
set vars(rc_best,cap_table)                        /nfs/vrg/cmc/cmc/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/tcbn65gplus_200a/TSMCHOME/digital/Back_End/lef/tcbn65gplus_200a/techfiles/captable/cln65g+_1p09m+alrdl_rcbest_top2.captable
# [dtop] v5: foundry qrcTechFile (typical; the PDK has no worst / best one) for post-route extraction
set vars(rc_best,qx_tech_file)                     /CMC/kits/tsmc_65nm/CRN65GP-OA/TN65CMSP018K3_V1.0C/Assura/online/1p9m_6X1Z1U/qrcTechFile
#set vars(rc_best,T)                                ""
# [dtop] v5: pre-route RC calibrated to QRC: Quantus / captable at TT = R x0.943, C x1.111 (clock nets C x1.041)
set vars(rc_best,pre_route_res_factor)             0.943
set vars(rc_best,pre_route_cap_factor)             1.111
set vars(rc_best,pre_route_clk_res_factor)         0.943
set vars(rc_best,pre_route_clk_cap_factor)         1.041
# [dtop] v5: rc_best = the qrcTechFile x captable rc_best / rc_typical: R x0.676, ground C x1.005, coupling C x1.178 (clock C x1.029)
set vars(rc_best,post_route_res_factor)            "0.676 0.676 0.676"
set vars(rc_best,post_route_cap_factor)            "1.005 1.005 1.005"
set vars(rc_best,post_route_xcap_factor)           "1.178 1.178 1.178"
set vars(rc_best,post_route_clk_res_factor)        "0.676 0.676 0.676"
set vars(rc_best,post_route_clk_cap_factor)        "1.029 1.029 1.029"
#set vars(rc_best,xcap_factor)                      ""
#set vars(rc_typical,qx_lib_file)                   ""
#set vars(rc_typical,qx_conf_file)                  ""
set vars(rc_typical,cap_table)                     /nfs/vrg/cmc/cmc/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/tcbn65gplus_200a/TSMCHOME/digital/Back_End/lef/tcbn65gplus_200a/techfiles/captable/cln65g+_1p09m+alrdl_typical_top2.captable
# [dtop] v5: foundry qrcTechFile (typical; the PDK has no worst / best one) for post-route extraction
set vars(rc_typical,qx_tech_file)                  /CMC/kits/tsmc_65nm/CRN65GP-OA/TN65CMSP018K3_V1.0C/Assura/online/1p9m_6X1Z1U/qrcTechFile
#set vars(rc_typical,T)                             ""
# [dtop] v5: pre-route RC calibrated to QRC: Quantus / captable at TT = R x0.943, C x1.111 (clock nets C x1.041)
set vars(rc_typical,pre_route_res_factor)          0.943
set vars(rc_typical,pre_route_cap_factor)          1.111
set vars(rc_typical,pre_route_clk_res_factor)      0.943
set vars(rc_typical,pre_route_clk_cap_factor)      1.041
# [dtop] v5: rc_typical = the qrcTechFile as it is
set vars(rc_typical,post_route_res_factor)         "1.0 1.0 1.0"
set vars(rc_typical,post_route_cap_factor)         "1.0 1.0 1.0"
set vars(rc_typical,post_route_xcap_factor)        "1.0 1.0 1.0"
set vars(rc_typical,post_route_clk_res_factor)     "1.0 1.0 1.0"
set vars(rc_typical,post_route_clk_cap_factor)     "1.0 1.0 1.0"
#set vars(rc_typical,xcap_factor)                   ""
#set vars(rc_worst,qx_lib_file)                     ""
#set vars(rc_worst,qx_conf_file)                    ""
set vars(rc_worst,cap_table)                       /nfs/vrg/cmc/cmc/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/tcbn65gplus_200a/TSMCHOME/digital/Back_End/lef/tcbn65gplus_200a/techfiles/captable/cln65g+_1p09m+alrdl_rcworst_top2.captable
# [dtop] v5: foundry qrcTechFile (typical; the PDK has no worst / best one) for post-route extraction
set vars(rc_worst,qx_tech_file)                    /CMC/kits/tsmc_65nm/CRN65GP-OA/TN65CMSP018K3_V1.0C/Assura/online/1p9m_6X1Z1U/qrcTechFile
#set vars(rc_worst,T)                               ""
# [dtop] v5: pre-route RC calibrated to QRC: Quantus / captable at TT = R x0.943, C x1.111 (clock nets C x1.041)
set vars(rc_worst,pre_route_res_factor)            0.943
set vars(rc_worst,pre_route_cap_factor)            1.111
set vars(rc_worst,pre_route_clk_res_factor)        0.943
set vars(rc_worst,pre_route_clk_cap_factor)        1.041
# [dtop] v5: rc_worst = the qrcTechFile x captable rc_worst / rc_typical: R x1.482, ground C x1.000, coupling C x0.836 (clock C x0.978)
set vars(rc_worst,post_route_res_factor)           "1.482 1.482 1.482"
set vars(rc_worst,post_route_cap_factor)           "1.000 1.000 1.000"
set vars(rc_worst,post_route_xcap_factor)          "0.836 0.836 0.836"
set vars(rc_worst,post_route_clk_res_factor)       "1.482 1.482 1.482"
set vars(rc_worst,post_route_clk_cap_factor)       "0.978 0.978 0.978"
#set vars(rc_worst,xcap_factor)                     ""


#######################################################################
# Define delay corners ...
#-----------------------------------------------------------------
# [dtop] OCV derates are on (enable_ocv pre_postcts), so CPPR must be on too: setup and hold
set vars(enable_cppr)                    both
set vars(delay_corners)                  "ff tt ss"
# [dtop] flat OCV derate (11/20 decision, same as PrimeTime-SI d5): cells +-5 %, nets +-3 %, clock and data
set vars(ff,clock_cell_early)            0.95
set vars(ff,clock_cell_late)             1.05
set vars(ff,clock_net_early)             0.97
set vars(ff,clock_net_late)              1.03
set vars(ff,data_cell_early)             0.95
set vars(ff,data_cell_late)              1.05
set vars(ff,data_net_early)              0.97
set vars(ff,data_net_late)               1.03
set vars(ff,rc_corner)                   rc_best
set vars(ff,library_set)                 best
# set vars(ff,cell_check_late)             
# set vars(ff,cell_check_early)            
# [dtop] flat OCV derate (11/20 decision, same as PrimeTime-SI d5): cells +-5 %, nets +-3 %, clock and data
set vars(tt,clock_cell_early)            0.95
set vars(tt,clock_cell_late)             1.05
set vars(tt,clock_net_early)             0.97
set vars(tt,clock_net_late)              1.03
set vars(tt,data_cell_early)             0.95
set vars(tt,data_cell_late)              1.05
set vars(tt,data_net_early)              0.97
set vars(tt,data_net_late)               1.03
set vars(tt,rc_corner)                   rc_typical
set vars(tt,library_set)                 typical
# set vars(tt,cell_check_late)             
# set vars(tt,cell_check_early)            
# [dtop] flat OCV derate (11/20 decision, same as PrimeTime-SI d5): cells +-5 %, nets +-3 %, clock and data
set vars(ss,clock_cell_early)            0.95
set vars(ss,clock_cell_late)             1.05
set vars(ss,clock_net_early)             0.97
set vars(ss,clock_net_late)              1.03
set vars(ss,data_cell_early)             0.95
set vars(ss,data_cell_late)              1.05
set vars(ss,data_net_early)              0.97
set vars(ss,data_net_late)               1.03
set vars(ss,rc_corner)                   rc_worst
set vars(ss,library_set)                 worst
# set vars(ss,cell_check_late)             
# set vars(ss,cell_check_early)            


#######################################################################
# Define constraints modes ...
#-----------------------------------------------------------------
set vars(constraint_modes)               func
# [dtop] + macro pins
set vars(func,pre_cts_sdc)               "${DESIGN_ROOT}/synth/outputs/constraints_synth.sdc [file normalize macro_paths.sdc]"
#set vars(func,incr_cts_sdc) ""
#set vars(func,post_cts_sdc) ""
#set vars(func,ilm_pre_cts_sdc) ""
#set vars(func,ilm_incr_cts_sdc) ""
#set vars(func,ilm_post_cts_sdc) ""


#######################################################################
# Define analysis views ...
#-----------------------------------------------------------------
set vars(default_hold_view)              func_ff
set vars(default_setup_view)             func_ss
# [dtop] v7: hold is checked and fixed in all three corners. In v6 only func_ff was a hold view,
# but the worst hold paths are the input paths in func_ss (the clock tree is slowest there and the
# input delay is a fixed 0.05 ns): PrimeTime-SI d5 hold SS -0.031, TT -0.022, FF -0.019 ns.
set vars(hold_analysis_views)            "func_ff func_tt func_ss"
set vars(func_ss,constraint_mode)        func
set vars(func_ss,delay_corner)           ss
set vars(setup_analysis_views)           func_ss
set vars(func_ff,constraint_mode)        func
set vars(func_ff,delay_corner)           ff
# [dtop] v7: typical view (before v7 it was made only in the post_signoff plug-in)
set vars(func_tt,constraint_mode)        func
set vars(func_tt,delay_corner)           tt
set vars(active_hold_views)              "func_ff func_tt func_ss"
set vars(active_setup_views)             func_ss


#######################################################################
# Define power settings ...
#-----------------------------------------------------------------
set vars(power_analysis_view)                      func_ff
# set vars(leakage_power_effort)                     low
# set vars(dynamic_power_effort)                     low
#set vars(activity_file)                            ""
set vars(activity_file_format)                     TCF
set vars(report_power)                             TRUE
#set vars(cpf_file)                                 ""
set vars(cpf_keep_rows)                            FALSE
set vars(cpf_power_domain)                         FALSE
set vars(cpf_power_switch)                         FALSE
set vars(cpf_isolation)                            FALSE
set vars(cpf_state_retention)                      FALSE
set vars(cpf_level_shifter)                        FALSE


#######################################################################
# Define tool specific options ...
#-----------------------------------------------------------------

# [dtop] M8/M9 left for the chip top (07: Calibre found M9/VIA8 errors with 10)
set vars(max_route_layer)                          7
set vars(generate_tracks)                          TRUE
# [dtop] v5: post-route optimization with TQuantus (the qrcTechFile; low = captables)
set vars(postroute_extraction_effort)              medium
set vars(multi_cut_effort)                         low
set vars(litho_driven_routing)                     FALSE
set vars(postroute_spread_wires)                   FALSE

#set vars(delta_delay_threshold)                    ""
#set vars(celtic_settings)                          ""
#set vars(coupling_c_thresh)                        ""
#set vars(relative_c_thresh)                        ""
#set vars(total_c_thresh)                           ""
set vars(si_analysis_type)                         default
# [dtop] v5: signoff extraction with IQuantus (same C as stand-alone Quantus within 0.1 % at TT)
set vars(signoff_extraction_effort)                high
set vars(antenna_diode)                            "ANTENNA"

set vars(metalfill)                                false
#set vars(metalfill_tcl)                            ""
#set vars(gds_files) ""
#set vars(qrc_layer_map) ""
#set vars(qrc_library) ""
#set vars(qrc_config_file) ""
#set vars(gds_layer_map)                            ""
#set vars(oa_abstract_name)                         ""
#set vars(oa_layout_name)                           ""
#set vars(oa_ref_lib)                               ""
#set vars(oa_design_lib)                            ""
#set vars(oa_design_cell)                           ""
#set vars(oa_design_view)                           ""

set vars(local_cpus)                               8
#set vars(remote_hosts)                             ""
#set vars(cpu_per_remote_host)                      ""
set vars(distribute)                               local
#set vars(custom,script) ""
#set vars(lsf,queue) ""
#set vars(lsf,resource) ""
#set vars(lsf,args) ""
#set vars(rsh,host_list) ""
#set vars(distribute_timeout)                       ""

