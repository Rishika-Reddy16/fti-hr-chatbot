import axios from "axios";

const BASE_URL = 'https://fti-hr-flask-backend-bpcrcnf6f6drdtay.canadacentral-01.azurewebsites.net';


const send = (payload) => {
  // const config = {
  //   headers: {
  //     Authorization: `Bearer ${token}`,
  //     "Content-Type": "application/json",
  //   },
  // };
  return axios.post(`${BASE_URL}/chat`, payload);
};

const history = () => {
  return axios.get(`${BASE_URL}/history`);
};

const clear = () => {
  return axios.get(`${BASE_URL}/clear`);
};

export { send, history, clear };
