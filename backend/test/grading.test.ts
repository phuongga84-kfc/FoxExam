import {test} from "node:test";
import assert from "node:assert/strict";
import {grade,validAnswer} from "../src/services/grading.js";
import type {Question} from "../src/validators/domain.js";
const base:Question={type:"boolean",options:["a","b","c","d"],correct:[0,1,2,3],text:"Đánh giá",points:1,explanation:""};
test("THPT đúng 0 đến 4 ý và phân biệt sai với bỏ trống",()=>{
 [0,.1,.25,.5,1].forEach((points,hits)=>{const a=[0,1,2,3].map(i=>2*i+Number(i<hits));assert.equal(grade(base,a).earned,points);assert.equal(grade(base,a).complete,true)});
 assert.equal(grade(base,[1,3,5]).complete,false);assert.equal(validAnswer(base,[0,1,3,5]),false);
 assert.equal(grade({...base,scale:[0,.2,.4,.6,1],points:2},[1,3,4,6]).earned,.8);
});
test("đáp án ngắn tương đương chính xác",()=>{
 const q:Question={...base,type:"short",options:[],correct:[],points:.5,accepted:["1/2","một nửa"]};
 for(const a of ["0,5","0.5","2 / 4","-1/-2"," một   nửa "])assert.equal(grade(q,a).earned,.5);
 for(const a of ["500/100","0/0","0.50000000000000000001","xyz",""]) assert.equal(grade(q,a).earned,0);
});