import React from 'react'; import { Route, Routes } from 'react-router-dom'; import { boot } from './boot.jsx'; import Student from '../client/src/student/Student.jsx';
boot({ roles:['student'], router:1, view:p => <Routes><Route path="/main/*" element={<Student {...p} />} /></Routes> });
