"use strict";
gBindEditor();gBindPointer();gBindWorkspace();gBindV8();gBindStudy();if(typeof gBindManagerDock==='function')gBindManagerDock();gBindResultsWorkspace();gBindTrace();gBindRunWorkspace();gBindMeasurements();gBindJsonWorkspace();gLoad(gPreset("slider"),false);
if(typeof gEngBind==='function')gEngBind();

if(typeof gBindRunComparison==='function')gBindRunComparison();
if(typeof gBindModelAudit==='function')gBindModelAudit();

if(typeof gBindCommandLayout==='function')gBindCommandLayout();
if(typeof gBindNotices==='function')gBindNotices();

if(typeof gBindSpecializedTools==='function')gBindSpecializedTools();
if(typeof gBindForceWorkspace==='function')gBindForceWorkspace();
if(typeof gBindMachineDemos==='function')gBindMachineDemos();

if(typeof gBindSmartSelection==='function')gBindSmartSelection();
if(typeof gBindMotionWorkspace==='function')gBindMotionWorkspace();
if(typeof gBindLoadWorkspace==='function')gBindLoadWorkspace();


if(typeof gBindVideoExport==='function')gBindVideoExport();
