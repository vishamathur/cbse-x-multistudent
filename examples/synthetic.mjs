// Entirely original fictional data. Not an official source, exam, or actual AI response.
export const corpus=[
 {id:'demo-science',subject:'086',year:'demo',kind:'sample-marking-scheme',status:'linked',url:'https://example.invalid/synthetic-science',pages:['Photosynthesis converts light energy into stored chemical energy. Chlorophyll absorbs light energy.']},
 {id:'demo-math',subject:'041',year:'demo',kind:'sample-marking-scheme',status:'linked',url:'https://example.invalid/synthetic-math',pages:['A rectangle area is length multiplied by width in square units.']}
];
export const row={question:'1',rule:'Synthetic rubric: identify energy conversion and absorption',status:'scored',max:2,awarded:1,evidence:'Illustrative answer',sourceUrl:corpus[0].url,sourcePage:1,sourceQuestion:'1',sourceSha256:'fixture-not-a-real-source-hash',questionPage:1,answerPages:[1],units:[{name:'Energy conversion',max:1,awarded:1},{name:'Absorption',max:1,awarded:0}]};
export const pass=(model,rows=[row])=>({model,report:{policyId:'synthetic-v1',rows}});
