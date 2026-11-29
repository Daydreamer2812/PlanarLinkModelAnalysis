"use strict";
gBindEditor();gBindPointer();gBindWorkspace();gBindV8();gBindStudy();gBindResultsWorkspace();gBindTrace();gBindRunWorkspace();gBindMeasurements();gBindJsonWorkspace();gLoad(gPreset("slider"),false);
if(typeof gEngBind==='function')gEngBind();

if(typeof gBindRunComparison==='function')gBindRunComparison();
if(typeof gBindModelAudit==='function')gBindModelAudit();

if(typeof gBindCommandLayout==='function')gBindCommandLayout();
if(typeof gBindNotices==='function')gBindNotices();
