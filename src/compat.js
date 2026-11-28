"use strict";
if(!Array.prototype.at)Object.defineProperty(Array.prototype,"at",{configurable:true,writable:true,value:function(index){const i=Math.trunc(Number(index)||0),n=this.length,j=i<0?n+i:i;return j>=0&&j<n?this[j]:undefined}});if(!Object.hasOwn)Object.hasOwn=function(o,k){return Object.prototype.hasOwnProperty.call(o,k)};
