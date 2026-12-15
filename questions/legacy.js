const oldQuestion = location.hash.match(/^#q-(00[1-9]|0[1-9][0-9]|10[01])$/);
location.replace(oldQuestion ? './' + oldQuestion[1] + '/' : '../#archive');
