/* HIIT&Run v2 – data. Flyttad oförändrad ur index.html (23ba3d7). */
export const BANK = [
  ['Goblet squats','ben'], ['Weighted lunges','ben'], ['Jump squats','ben'],
  ['Sandbag lunges','ben'], ['Box step-ups','ben'], ['Wall balls','ben'],
  ['Gorilla rows','drag'], ['Bent-over rows','drag'], ['Renegade rows','drag'],
  ['Kettlebell swings','drag'], ['Deadlifts','drag'], ['Upright rows','drag'],
  ['Push-ups','tryck'], ['Thrusters','tryck'], ['Push press','tryck'],
  ['Dips','tryck'], ['Pike push-ups','tryck'],
  ['Burpee box jumps','helkropp'], ['Burpees','helkropp'], ['Devil\u2019s press','helkropp'],
  ['Man makers','helkropp'], ['Box jumps','helkropp'],
  ['Sit-ups','core'], ['Russian twists','core'], ['Mountain climbers','core'],
  ['Plank shoulder taps','core'], ['Hollow rocks','core'], ['V-ups','core'],
];
export const REPS = {ben:[10,12,15,20], drag:[12,15,20,25], tryck:[10,12,15,20], helkropp:[8,10,12], core:[15,20,25,30]};
export const PAIRS = [['ben','drag'],['ben','helkropp'],['drag','tryck'],['helkropp','core'],['ben','core'],['drag','helkropp'],['tryck','core']];

export const EQUIP = ['Kroppsvikt','Kettlebell','Hantlar','Viktskiva','Skivstång','Sandsäck','Slamball','Medicinboll','Annat'];
export const SHORT = {'Kroppsvikt':'BW','Kettlebell':'KB','Hantlar':'DB','Viktskiva':'WP','Skivstång':'BB','Sandsäck':'SB','Slamball':'SL','Medicinboll':'MB','Annat':''};

/* Deadly Dozen – de tolv Labours i ordning, med tävlingsvikter herr/dam */
export const DD = [
  ['Farmers carry','Kettlebell',240,'m',   2,24,  2,16],
  ['Marklyft','Kettlebell',        60,'reps',1,32, 1,24],
  ['Lunges','Hantlar',             60,'m',   2,12.5,2,7.5],
  ['Snatch (alt.)','Hantlar',      60,'reps',1,15, 1,9],
  ['Burpee broad jump','Kroppsvikt',60,'m',  0,0,  0,0],
  ['Goblet squat','Kettlebell',    60,'reps',1,16, 1,12],
  ['Front carry','Viktskiva',     240,'m',   1,25, 1,20],
  ['Push press','Hantlar',         60,'reps',2,12.5,2,6],
  ['Bear crawl','Kroppsvikt',     120,'m',   0,0,  0,0],
  ['Clean & press','Viktskiva',    60,'reps',1,15, 1,10],
  ['Overhead carry','Viktskiva',  180,'m',   1,15, 1,10],
  ['Devil press','Hantlar',        20,'reps',2,10, 2,5],
];
